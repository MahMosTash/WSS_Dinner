#!/usr/bin/env python3
"""Read-only Telegram participant exporter for the WSS Dinner app.

Strictly read-only:
- Lists dialogs to locate the exact target group title ("WSS 10 All staff").
- Verifies group identity (exact title match) before reading members.
- Paginates through accessible group participants, skipping bots & deleted users.
- Extracts ONLY: telegramUserId, firstName, lastName, telegramUsername.
- NEVER sends messages, invites users, modifies chats, reads messages, or exports phone numbers.
- NEVER prints credentials, secrets, or session strings.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import shutil
import sys
import tempfile
from pathlib import Path

from dotenv import load_dotenv
from telethon import TelegramClient, utils
from telethon.errors import ChannelPrivateError, ChatAdminRequiredError, FloodWaitError
from telethon.sessions import StringSession


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Read-only Telegram group member exporter for WSS Dinner.")
    p.add_argument(
        "--group-title",
        default=os.getenv("TELEGRAM_GROUP_TITLE", "WSS 10 All staff"),
        help="Exact Telegram group title to match (default: 'WSS 10 All staff')",
    )
    p.add_argument(
        "--chat-id",
        type=int,
        default=None,
        help="Optional exact Telegram peer/dialog ID to disambiguate when multiple chats share a title",
    )
    p.add_argument(
        "--env-file",
        default=None,
        help="Optional external .env file to read TELEGRAM_API_ID / TELEGRAM_API_HASH from (read-only)",
    )
    p.add_argument(
        "--session-string-file",
        default=None,
        help="Optional path to a Telethon StringSession file (read in memory; touches no session DB)",
    )
    p.add_argument(
        "--session-path",
        default=None,
        help="Optional path to a Telethon .session file (without .session suffix)",
    )
    p.add_argument(
        "--readonly-copy",
        action="store_true",
        help="Copy --session-path to a temporary directory before connecting so the original file is untouched",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Verify group match and report counts to stderr without writing participant JSON to stdout",
    )
    return p.parse_args()


def load_credentials(args: argparse.Namespace) -> tuple[int, str, StringSession | str]:
    if args.env_file:
        load_dotenv(Path(args.env_file).expanduser(), override=False)

    api_id_raw = os.getenv("TELEGRAM_API_ID", "").strip()
    api_hash = os.getenv("TELEGRAM_API_HASH", "").strip()
    if not api_id_raw or not api_hash:
        raise SystemExit("Missing TELEGRAM_API_ID or TELEGRAM_API_HASH in environment.")

    session_string = os.getenv("TELEGRAM_SESSION_STRING", "").strip()
    if not session_string and args.session_string_file:
        p = Path(args.session_string_file).expanduser()
        if p.is_file():
            session_string = p.read_text(encoding="utf-8").strip()

    if session_string:
        return int(api_id_raw), api_hash, StringSession(session_string)

    session_path = args.session_path or os.getenv("TELEGRAM_SESSION_PATH", "").strip()
    if not session_path:
        raise SystemExit("Provide TELEGRAM_SESSION_STRING, --session-string-file, or --session-path.")
    return int(api_id_raw), api_hash, str(Path(session_path).expanduser())


async def export_members(args: argparse.Namespace) -> None:
    api_id, api_hash, session = load_credentials(args)
    tmpdir = None
    if isinstance(session, str) and args.readonly_copy:
        src = Path(session if session.endswith(".session") else f"{session}.session")
        if not src.is_file():
            raise SystemExit(f"Session file not found: {src}")
        tmpdir = tempfile.TemporaryDirectory()
        dst = Path(tmpdir.name) / "ro.session"
        shutil.copyfile(src, dst)
        session = str(Path(tmpdir.name) / "ro")

    client = TelegramClient(
        session,
        api_id,
        api_hash,
        connection_retries=3,
        retry_delay=3,
        auto_reconnect=False,
    )
    await client.connect()
    try:
        if not await client.is_user_authorized():
            raise SystemExit("Telegram session is not authorized. Authenticate interactively first.")

        target_title = args.group_title.strip()
        exact_matches = []
        near_matches = []

        async for dialog in client.iter_dialogs():
            if not (dialog.is_group or dialog.is_channel):
                continue
            if args.chat_id is not None and int(dialog.id) == args.chat_id:
                exact_matches = [dialog]
                break
            title = (dialog.title or "").strip()
            if title == target_title:
                exact_matches.append(dialog)
            elif "wss" in title.lower() or target_title.lower() in title.lower():
                near_matches.append((int(dialog.id), title))

        if len(exact_matches) == 0:
            print(f"ERROR: Exact group title '{target_title}' not found.", file=sys.stderr)
            if near_matches:
                print("Similar group titles found (not imported):", file=sys.stderr)
                for gid, gtitle in near_matches[:10]:
                    print(f"  - {gtitle} (id={gid})", file=sys.stderr)
            raise SystemExit(2)

        if len(exact_matches) > 1:
            # Prefer actual groups over broadcast channels when a linked channel shares the same title
            only_groups = [d for d in exact_matches if d.is_group]
            if len(only_groups) == 1:
                exact_matches = only_groups
            else:
                print(
                    f"ERROR: Multiple chats matched exact title '{target_title}'. Pass --chat-id to select one:",
                    file=sys.stderr,
                )
                for d in exact_matches:
                    kind = "group" if d.is_group else "channel"
                    cnt = getattr(d.entity, "participants_count", None)
                    print(f"  - id={int(d.id)} kind={kind} members={cnt} title={d.title!r}", file=sys.stderr)
                raise SystemExit(3)

        target = exact_matches[0]
        entity = target.entity
        peer_id = utils.get_peer_id(entity)
        print(
            f"Verified Telegram group: title='{target.title}', peer_id={peer_id}",
            file=sys.stderr,
        )

        seen_ids: set[str] = set()
        participants: list[dict[str, str | None]] = []
        bots_skipped = 0
        deleted_skipped = 0
        total_raw = 0
        limited = False

        try:
            async for member in client.iter_participants(entity):
                total_raw += 1
                if getattr(member, "bot", False):
                    bots_skipped += 1
                    continue
                if getattr(member, "deleted", False):
                    deleted_skipped += 1
                    continue
                tg_id = str(member.id)
                if tg_id in seen_ids:
                    continue
                seen_ids.add(tg_id)
                first_name = (getattr(member, "first_name", None) or "").strip()
                last_name = (getattr(member, "last_name", None) or "").strip() or None
                username = (getattr(member, "username", None) or "").strip() or None
                if not first_name and username:
                    first_name = username
                if not first_name:
                    first_name = f"User {tg_id}"
                participants.append(
                    {
                        "telegramUserId": tg_id,
                        "firstName": first_name,
                        "lastName": last_name,
                        "telegramUsername": username,
                    }
                )
        except (ChatAdminRequiredError, ChannelPrivateError) as exc:
            limited = True
            print(
                f"LIMITATION: Telegram restricted participant listing ({type(exc).__name__}). "
                "Use the administrative CSV import fallback.",
                file=sys.stderr,
            )
        except FloodWaitError as exc:
            limited = True
            print(f"LIMITATION: Telegram rate-limited participant listing (wait {exc.seconds}s).", file=sys.stderr)

        reported_total = getattr(entity, "participants_count", None)
        print(
            f"Summary: raw_fetched={total_raw}, eligible={len(participants)}, "
            f"bots_skipped={bots_skipped}, deleted_skipped={deleted_skipped}, "
            f"telegram_reported_count={reported_total}, limited={limited}",
            file=sys.stderr,
        )

        if not args.dry_run:
            payload = {
                "group": {
                    "title": target.title,
                    "peerId": str(peer_id),
                    "reportedCount": reported_total,
                    "limited": limited,
                },
                "participants": participants,
            }
            sys.stdout.write(json.dumps(payload, ensure_ascii=False))
            sys.stdout.write("\n")
    finally:
        await client.disconnect()
        if tmpdir is not None:
            tmpdir.cleanup()


def main() -> None:
    asyncio.run(export_members(parse_args()))


if __name__ == "__main__":
    main()
