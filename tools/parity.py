#!/usr/bin/env python3
r"""Track how far Play matches Morrowind.exe, from one ledger of read functions.

**What it reads.** ``viewer-shell/cs-ghidra/PARITY_LEDGER.tsv``: one row per function
or rule of the game, saying whether Play does what the unpatched game does. It is
tab-separated, LF or CRLF, UTF-8 (a BOM is tolerated), and its first line is exactly::

    address	name	topic	wg_location	status	source	note

Every later line has those seven fields (an empty last field still needs its tab).
Blank lines are skipped. The rules ``--check`` enforces, each reported with its line:

- ``address`` is empty, ``0x`` and hex digits (``0x4de380``, ``0x0040ba10``), or a range
  of two such (``0x460377-0x4603b0``). Case is ignored.
- ``name`` or ``address``: at least one is given. ``topic`` is not empty (the topic
  file's name, as in ``names.tsv``'s topic column, e.g. ``magic.md``).
- ``status`` is one of ``matches``, ``differs``, ``guess``, ``not_ported``,
  ``out_of_scope``, or empty; empty only when ``note`` is ``unread`` (case and
  surrounding spaces ignored), and such a row is counted as *unread*.
- The same address and name twice is an error (addresses compared by value, so
  ``0x0040ba10`` and ``0x40BA10`` are one; names compared ignoring case).

**What it writes.** ``report`` (the default) writes ``viewer-shell/cs-ghidra/PARITY.md``:
the rows per status, overall and per topic (topics sorted), and the share matched.
In scope is every row except ``out_of_scope``; unread rows are in scope and not
matched; matched is status ``matches``. The percent is matched / in scope, to one
decimal place (``n/a`` with nothing in scope). No timestamps, so a rerun on the same
files writes the same bytes. The report refuses to write when the ledger fails the
check.

It also counts two kinds of open work elsewhere, by these rules:

- **Open guesses in TODO.md.** A guess block starts at a column-0 bullet whose text
  (bold or not) starts with ``Guesses`` and says ``confirm or correct`` (``- **Guesses
  to confirm or correct in Ghidra (...)**``, ``- Guesses in Play's faction conditions to
  confirm or correct ...``) and runs to the next blank line or the next line that starts
  at column 0. In a block each *leaf* bullet (an indented ``-`` line whose next bullet
  in the block is not indented deeper) is one guess, so a bullet that only groups
  others is not counted twice; a leaf that starts ``Still to do`` is work, not a guess,
  and is left out; a block with no counted bullets counts as one. Outside a block, a
  column-0 bullet that starts ``Guess`` (``- Guess:``, ``- Guess (joystick, ...)``) is
  one guess.
- **Open rows in OPEN.md.** Every table row (a line beginning ``|``) that is not a
  separator (``|---|...``) and not a header (the row just above a separator).

**Modes.**

- ``report`` (default): check, then write the report; print the summary.
- ``--check``: check only; print the summary, or every problem as ``path:line: message``
  and exit 1.
- ``--check-fresh``: as ``--check``, and also exit 1 when the report file is missing or
  differs from what ``report`` would write. CI runs ``--check`` alone, since the TODO.md
  and OPEN.md counts move with most patches; run ``report`` when the ledger changes.

``--sync`` first rebuilds a marked block at the end of TODO.md (``differs`` and
``not_ported`` rows) and of OPEN.md (``guess`` rows) with every such row not already
named by address elsewhere in either file, then writes the report. Run it after every
research or parity round.

A missing ledger is not an error: it prints that the ledger is not seeded yet and exits
0 (``--require-ledger`` makes it exit 1). Missing TODO.md or OPEN.md count as 0, said in
the summary. Standard library only.

Usage::

    python3 tools/parity.py              # write viewer-shell/cs-ghidra/PARITY.md
    python3 tools/parity.py --check
    python3 tools/parity.py --check-fresh
    python3 tools/parity.py --ledger L.tsv --todo T.md --open O.md --out P.md
"""

from __future__ import annotations

import argparse
import re
import sys
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Final

REPO: Final = Path(__file__).resolve().parent.parent
GHIDRA: Final = REPO / "viewer-shell" / "cs-ghidra"
DEFAULT_LEDGER: Final = GHIDRA / "PARITY_LEDGER.tsv"
DEFAULT_OUT: Final = GHIDRA / "PARITY.md"
DEFAULT_TODO: Final = REPO / "TODO.md"
DEFAULT_OPEN: Final = GHIDRA / "OPEN.md"

COLUMNS: Final = ("address", "name", "topic", "wg_location", "status", "source", "note")
HEADER: Final = "\t".join(COLUMNS)
UNREAD: Final = "unread"
# Report order: in scope first, matched first; out_of_scope last.
STATUSES: Final = ("matches", "differs", "guess", "not_ported", UNREAD, "out_of_scope")
KNOWN: Final = frozenset(s for s in STATUSES if s != UNREAD)

_HEX: Final = r"0x[0-9a-fA-F]+"
ADDRESS_RE: Final = re.compile(rf"^{_HEX}(-{_HEX})?$")
GUESS_HEAD_RE: Final = re.compile(r"^- (\*\*)?Guesses\b.*confirm or correct")
GUESS_ONE_RE: Final = re.compile(r"^- (\*\*)?Guess\b")
BULLET_RE: Final = re.compile(r"^(\s+)- (.*)$")
NOT_A_GUESS_RE: Final = re.compile(r"^(\*\*)?Still to do\b", re.IGNORECASE)
SEPARATOR_RE: Final = re.compile(r"^\|[\s:|-]*-[\s:|-]*$")


@dataclass
class Row:
    """One ledger row, with the line it came from."""

    line: int
    address: str
    name: str
    topic: str
    wg_location: str
    status: str  # one of STATUSES (an empty status is stored as UNREAD)
    source: str
    note: str


@dataclass
class Ledger:
    """A parsed ledger and its problems."""

    rows: list[Row] = field(default_factory=list)
    problems: list[str] = field(default_factory=list)


def _address_key(address: str) -> tuple[int, ...]:
    return tuple(int(part, 16) for part in address.split("-"))


def parse_ledger(path: Path) -> Ledger:
    """Read and check a ledger. Problems are ``path:line: message`` strings.

    Args:
        path: The ledger file (it must exist).

    Returns:
        The rows that passed, and every problem found.
    """
    out = Ledger()
    text = path.read_text(encoding="utf-8-sig")
    lines = text.splitlines()
    if not lines or lines[0].rstrip("\r") != HEADER:
        got = lines[0] if lines else "(empty file)"
        out.problems.append(
            f"{path}:1: header must be exactly {HEADER!r} (tab-separated), got {got!r}"
        )
        return out
    seen: dict[tuple[tuple[int, ...], str], int] = {}
    for number, raw in enumerate(lines[1:], start=2):
        line = raw.rstrip("\r")
        if not line.strip():
            continue
        where = f"{path}:{number}"
        cells = line.split("\t")
        if len(cells) != len(COLUMNS):
            out.problems.append(
                f"{where}: expected {len(COLUMNS)} tab-separated fields, got {len(cells)}"
                " (an empty last field still needs its tab)"
            )
            continue
        address, name, topic, wg_location, status, source, note = (c.strip() for c in cells)
        bad = False
        if address and not ADDRESS_RE.match(address):
            out.problems.append(
                f"{where}: address {address!r} is not 0x and hex digits, a range of two, or empty"
            )
            bad = True
        if not address and not name:
            out.problems.append(f"{where}: neither address nor name is given")
            bad = True
        if not topic:
            out.problems.append(f"{where}: topic is empty")
            bad = True
        if status:
            if status not in KNOWN:
                out.problems.append(
                    f"{where}: unknown status {status!r} (known: {', '.join(sorted(KNOWN))},"
                    " or empty with note 'unread')"
                )
                bad = True
        elif note.lower() != UNREAD:
            out.problems.append(
                f"{where}: empty status is allowed only with note 'unread', got note {note!r}"
            )
            bad = True
        if bad:
            continue
        key = (_address_key(address) if address else (), name.lower())
        if key in seen:
            out.problems.append(
                f"{where}: duplicate of line {seen[key]} (address {address!r}, name {name!r})"
            )
            continue
        seen[key] = number
        out.rows.append(
            Row(number, address, name, topic, wg_location, status or UNREAD, source, note)
        )
    return out


def count_todo_guesses(path: Path) -> int | None:
    """Count open guesses in TODO.md by the rule in this module's docstring.

    Returns:
        The count, or None when the file does not exist.
    """
    if not path.is_file():
        return None
    total = 0
    block: list[tuple[int, str]] | None = None  # (indent, text) of the block's bullets

    def close() -> None:
        nonlocal total
        if block is None:
            return
        leaves = [
            text
            for i, (ind, text) in enumerate(block)
            if i + 1 == len(block) or block[i + 1][0] <= ind
        ]
        total += sum(1 for t in leaves if not NOT_A_GUESS_RE.match(t)) or 1

    for raw in path.read_text(encoding="utf-8-sig").splitlines():
        line = raw.rstrip("\r")
        if GUESS_HEAD_RE.match(line):
            close()
            block = []
            continue
        if block is not None:
            if not line.strip() or not line[0].isspace():
                close()
                block = None
            else:
                bullet = BULLET_RE.match(line)
                if bullet:
                    block.append((len(bullet.group(1).expandtabs(4)), bullet.group(2)))
                continue
        if GUESS_ONE_RE.match(line):
            total += 1
    close()
    return total


def count_open_rows(path: Path) -> int | None:
    """Count OPEN.md's table rows, headers and separators left out.

    Returns:
        The count, or None when the file does not exist.
    """
    if not path.is_file():
        return None
    lines = [raw.rstrip("\r").strip() for raw in path.read_text(encoding="utf-8-sig").splitlines()]
    total = 0
    for i, line in enumerate(lines):
        if not line.startswith("|") or SEPARATOR_RE.match(line):
            continue
        following = lines[i + 1] if i + 1 < len(lines) else ""
        if following.startswith("|") and SEPARATOR_RE.match(following):
            continue  # a header
        total += 1
    return total


def _percent(matched: int, in_scope: int) -> str:
    return f"{100.0 * matched / in_scope:.1f}%" if in_scope else "n/a"


def _scope(counts: Counter[str]) -> tuple[int, int]:
    in_scope = sum(n for s, n in counts.items() if s != "out_of_scope")
    return in_scope, counts["matches"]


def _shown(path: Path) -> str:
    """A path as the report names it: repository-relative when inside it."""
    try:
        return path.resolve().relative_to(REPO).as_posix()
    except ValueError:
        return path.name


def _open_count(value: int | None) -> str:
    return "file not found" if value is None else str(value)


def summary(rows: list[Row], guesses: int | None, open_rows: int | None) -> str:
    """The one-line summary printed by every mode."""
    counts = Counter(r.status for r in rows)
    in_scope, matched = _scope(counts)
    return (
        f"parity: {len(rows)} rows, {in_scope} in scope, {matched} matched"
        f" ({_percent(matched, in_scope)}), {counts[UNREAD]} unread;"
        f" open guesses in TODO.md: {_open_count(guesses)};"
        f" open rows in OPEN.md: {_open_count(open_rows)}"
    )


def render(
    rows: list[Row],
    guesses: int | None,
    open_rows: int | None,
    ledger: Path,
    todo: Path,
    open_md: Path,
) -> str:
    """The report's text (Markdown, LF line ends, no timestamps)."""
    out: list[str] = []
    add = out.append
    add("# Play against Morrowind.exe: parity")
    add("")
    add(
        f"Written by `tools/parity.py` from `{_shown(ledger)}`; do not edit by hand. After changing"
        " the ledger run `python3 tools/parity.py` (and `--check` to validate it)."
    )
    add("")
    add(
        "How it counts: a row's status is one of matches, differs, guess, not_ported, out_of_scope,"
        " or unread (an empty status with the note `unread`). In scope is every row but"
        " out_of_scope, so unread rows count as in scope and not matched; matched is status"
        " matches; the percent is matched / in scope."
    )
    add("")
    add(
        f"Open guesses in `{_shown(todo)}`: each leaf bullet in a block whose column-0 bullet"
        " starts with Guesses and says confirm or correct, to the next blank or column-0 line"
        " (Still to do leaves left out; a block with none counted counts as one), and each"
        " column-0 bullet that starts with Guess."
        f" Open rows in `{_shown(open_md)}`: every table row but header and separator rows."
    )
    add("")
    add("## Overall")
    add("")
    counts = Counter(r.status for r in rows)
    add("| Status | Rows |")
    add("|---|---:|")
    for status in STATUSES:
        add(f"| {status} | {counts[status]} |")
    add(f"| **all** | {len(rows)} |")
    add("")
    in_scope, matched = _scope(counts)
    add(f"In scope: {in_scope}. Matched: {matched} ({_percent(matched, in_scope)}).")
    add("")
    add("## By topic")
    add("")
    add("| Topic | " + " | ".join(STATUSES) + " | in scope | % matched |")
    add("|---|" + "---:|" * (len(STATUSES) + 2))
    topics = sorted({r.topic for r in rows}, key=lambda t: (t.lower(), t))
    for topic in topics:
        tc = Counter(r.status for r in rows if r.topic == topic)
        ts, tm = _scope(tc)
        cells = " | ".join(str(tc[s]) for s in STATUSES)
        add(f"| {topic} | {cells} | {ts} | {_percent(tm, ts)} |")
    if not topics:
        add("| (no rows) |" + " |" * (len(STATUSES) + 2))
    add("")
    add("## Open elsewhere")
    add("")
    add(f"- Open guesses in TODO.md: {_open_count(guesses)}")
    add(f"- Open rows in OPEN.md: {_open_count(open_rows)}")
    add("")
    return "\n".join(out)


BEGIN: Final = "<!-- parity:begin -->"
END: Final = "<!-- parity:end -->"
TODO_HEAD: Final = (
    "## Parity findings from the ledger\n\n"
    "Every `differs` and `not_ported` row that nothing above names by address. Written by\n"
    "`python3 tools/parity.py --sync`; edit the ledger, not this block.\n"
)
OPEN_HEAD: Final = (
    "## From the parity ledger\n\n"
    "Every `guess` row that nothing above names by address. Written by\n"
    "`python3 tools/parity.py --sync`; edit the ledger, not this block.\n"
)


def _without_block(text: str) -> str:
    """The text less the generated block, ending in one newline."""
    text = re.sub(rf"{BEGIN}.*?{END}\n?", "", text, flags=re.DOTALL)
    return text.rstrip("\n") + "\n"


def sync_lists(rows: list[Row], todo: Path, open_md: Path) -> None:
    """Put each open ledger row into TODO.md or OPEN.md, rebuilding the generated blocks.

    A row already named by address outside the blocks is left to that text. A row that
    has since been settled drops out. Line ends are kept as the file had them.
    """
    texts = {p: p.read_bytes().decode("utf-8") for p in (todo, open_md)}
    ends = {p: "\r\n" if "\r\n" in t else "\n" for p, t in texts.items()}
    base = {p: _without_block(t.replace("\r\n", "\n")) for p, t in texts.items()}
    named = {int(a, 16) for t in base.values() for a in re.findall(_HEX, t)}

    def missing(*statuses: str) -> list[Row]:
        return [
            r for r in rows
            if r.status in statuses
            and not (r.address and _address_key(r.address)[0] in named)
        ]

    def what(r: Row) -> str:
        return r.note or f"{r.status}, no note in the ledger"

    bullets = "".join(
        f"- `{r.address}` {r.name} ({r.status}; `{r.wg_location or r.topic}`): {what(r)}\n"
        for r in missing("differs", "not_ported")
    )
    table = "| Source | Question | Conf. | App | Pri. |\n|---|---|---|---|---|\n" + "".join(
        f"| parity `{r.address}` {r.source} | {what(r).replace('|', '/')} | open "
        f"| {r.wg_location} |  |\n"
        for r in missing("guess")
    )
    for path, head, body in ((todo, TODO_HEAD, bullets), (open_md, OPEN_HEAD, table)):
        text = f"{base[path]}\n{BEGIN}\n{head}\n{body}{END}\n"
        path.write_bytes(text.replace("\n", ends[path]).encode("utf-8"))


def main(argv: list[str] | None = None) -> int:
    """Run a mode.

    Args:
        argv: Command-line arguments.

    Returns:
        0 on success (and when the ledger is not seeded yet), 1 on any problem.
    """
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("mode", nargs="?", choices=["report"], default="report",
                        help="write the report (the default)")
    parser.add_argument("--check", action="store_true",
                        help="validate the ledger only; exit 1 on any problem")
    parser.add_argument("--check-fresh", action="store_true",
                        help="as --check, and fail when the report is missing or stale")
    parser.add_argument("--sync", action="store_true",
                        help="put open ledger rows into TODO.md and OPEN.md, then report")
    parser.add_argument("--require-ledger", action="store_true",
                        help="exit 1 when the ledger does not exist")
    parser.add_argument("--ledger", type=Path, default=DEFAULT_LEDGER, help="the ledger (.tsv)")
    parser.add_argument("--todo", type=Path, default=DEFAULT_TODO, help="TODO.md")
    parser.add_argument("--open", dest="open_md", type=Path, default=DEFAULT_OPEN, help="OPEN.md")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="the report (.md)")
    args = parser.parse_args(argv)

    guesses = count_todo_guesses(args.todo)
    open_rows = count_open_rows(args.open_md)
    if not args.ledger.is_file():
        print(
            f"parity: ledger not seeded yet: {_shown(args.ledger)} (nothing checked or written);"
            f" open guesses in TODO.md: {_open_count(guesses)};"
            f" open rows in OPEN.md: {_open_count(open_rows)}"
        )
        return 1 if args.require_ledger else 0

    ledger = parse_ledger(args.ledger)
    if ledger.problems:
        for problem in ledger.problems:
            print(problem)
        print(f"parity: {len(ledger.problems)} problem(s) in {args.ledger}")
        return 1

    if args.sync:
        if args.check or args.check_fresh:
            parser.error("--sync writes files; run it without --check")
        if not (args.todo.is_file() and args.open_md.is_file()):
            print("parity: --sync needs both TODO.md and OPEN.md")
            return 1
        sync_lists(ledger.rows, args.todo, args.open_md)
        guesses = count_todo_guesses(args.todo)
        open_rows = count_open_rows(args.open_md)

    text = render(ledger.rows, guesses, open_rows, args.ledger, args.todo, args.open_md)
    print(summary(ledger.rows, guesses, open_rows))
    if args.check or args.check_fresh:
        if args.check_fresh:
            current = args.out.read_text(encoding="utf-8") if args.out.is_file() else None
            if current is None:
                print(f"parity: {args.out} is missing; run python3 tools/parity.py")
                return 1
            if current.replace("\r\n", "\n") != text:
                print(f"parity: {args.out} is stale; run python3 tools/parity.py")
                return 1
            print(f"parity: {args.out} is up to date")
        return 0

    args.out.write_text(text, encoding="utf-8", newline="\n")
    print(f"parity: wrote {args.out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
