#!/usr/bin/env python3
"""Build assets/docs-index.json, the paragraphs the Search view looks through.

Usage: python3 tools/build_docs_index.py <testbed-repo> [<commit>]   (commit defaults to origin/main)

It reads six documents of the testbed (github.com/thedaemon-wizard/pqc-qkd-HybridNetwork, Apache-2.0) at one
commit with `git show`, splits them into paragraphs, and records for each the heading it sits under and that
heading's GitHub anchor, so a result can link to the place it was taken from. Nothing is summarised or rewritten:
each paragraph is kept as written. The splitting rules are the ones the search was measured with:
  - HTML comments are removed; fenced code blocks are one paragraph each;
  - outside code, blank lines separate blocks; a heading is not a paragraph but names the blocks below it;
  - a table gives one paragraph per data row; a list gives one paragraph per top-level item;
  - paragraphs with fewer than three [a-z0-9]+ tokens are dropped.
The build fails if an anchor it would link to is not one GitHub would make from that file's headings.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

FILES = ["README.md", "docs/faq.md", "docs/LIMITATIONS.md", "docs/webui-pages.md", "docs/threat-model.md",
         "docs/breaking-our-own-lab.md"]
LIST_ITEM = re.compile(r"^(?:[-*+]|\d+[.)])\s+")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
FENCE = re.compile(r"^\s*(```|~~~)")
TABLE_SEP = re.compile(r"^\|?\s*:?-{2,}")
TOKEN = re.compile(r"[a-z0-9]+")
COMMENT = re.compile(r"<!--.*?-->", re.S)


def slug(heading: str) -> str:
    """GitHub's heading anchor: lower case, punctuation other than '-' and '_' dropped, spaces to '-'."""
    h = re.sub(r"`|\*\*|__", "", heading).strip().lower()
    h = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", h)
    h = re.sub(r"[^\w\- ]", "", h)
    return h.replace(" ", "-")


def blocks(text):
    """(kind, heading_index, lines) for each block; heading_index points into the file's heading list."""
    text = COMMENT.sub("", text)
    out, cur, code, in_code, hidx = [], [], [], False, -1

    def flush():
        nonlocal cur
        if cur:
            out.append(("text", hidx, cur))
            cur = []

    headings = []
    for ln in text.split("\n"):
        if in_code:
            if FENCE.match(ln):
                out.append(("code", hidx, code))
                in_code, code = False, []
            else:
                code.append(ln)
            continue
        if FENCE.match(ln):
            flush()
            in_code, code = True, []
            continue
        m = HEADING.match(ln)
        if m:
            flush()
            headings.append(m.group(2).strip())
            hidx = len(headings) - 1
            continue
        if not ln.strip():
            flush()
            continue
        cur.append(ln.rstrip())
    flush()
    if in_code and code:
        out.append(("code", hidx, code))
    return headings, out


def anchors_for(headings):
    seen, out = {}, []
    for h in headings:
        s = slug(h)
        n = seen.get(s, 0)
        seen[s] = n + 1
        out.append(s if n == 0 else f"{s}-{n}")
    return out


def paragraphs(kind, lines):
    if kind == "code":
        t = "\n".join(lines)
        yield t, t, "code"
    elif all(l.lstrip().startswith("|") for l in lines):
        header, rows = lines[0], lines[1:]
        if rows and TABLE_SEP.match(rows[0].strip()):
            rows = rows[1:]
        for r in rows:
            yield r, header + "\n" + r, "table-row"
    elif LIST_ITEM.match(lines[0]):
        items, cur = [], []
        for l in lines:
            if LIST_ITEM.match(l) and cur:
                items.append(cur)
                cur = []
            cur.append(l)
        if cur:
            items.append(cur)
        for it in items:
            t = "\n".join(it)
            yield t, t, "list-item"
    else:
        t = "\n".join(lines)
        yield t, t, "text"


def main():
    repo = sys.argv[1]
    commit = sys.argv[2] if len(sys.argv) > 2 else "origin/main"
    git = lambda *a: subprocess.run(["git", "-C", repo, *a], capture_output=True, text=True, check=True).stdout
    sha = git("rev-parse", commit).strip()
    date = git("show", "-s", "--format=%cs", sha).strip()
    out = {"source": "https://github.com/thedaemon-wizard/pqc-qkd-HybridNetwork", "licence": "Apache-2.0",
           "commit": sha, "date": date, "files": FILES, "paragraphs": []}
    for fi, path in enumerate(FILES):
        text = git("show", f"{sha}:{path}")
        headings, bl = blocks(text)
        anchors = anchors_for(headings)
        valid = set(anchors)
        for kind, hidx, lines in bl:
            sec = headings[hidx] if hidx >= 0 else ""
            anchor = anchors[hidx] if hidx >= 0 else ""
            if anchor and anchor not in valid:
                raise SystemExit(f"{path}: anchor {anchor!r} is not one of the file's headings")
            for shown, indexed, k in paragraphs(kind, lines):
                if len(TOKEN.findall(shown.lower())) < 3:
                    continue
                out["paragraphs"].append({"f": fi, "s": sec, "a": anchor, "k": k, "t": shown,
                                          "x": (sec + "\n" + indexed) if sec else indexed})
    dest = Path(__file__).resolve().parent.parent / "assets" / "docs-index.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    counts = {}
    for p in out["paragraphs"]:
        counts[FILES[p["f"]]] = counts.get(FILES[p["f"]], 0) + 1
    print(f"{len(out['paragraphs'])} paragraphs from {sha[:9]} ({date}): {counts} -> {dest.name}")


if __name__ == "__main__":
    main()
