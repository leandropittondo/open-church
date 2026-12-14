"""Build public/data/documents.json: IPB Constitution, Code of Discipline and Liturgy Principles,
Westminster Confession of Faith, Larger and Shorter Catechisms.

Usage:
  python3 -m pip install pypdf
  python3 scripts/build-documents.py <constituicao.pdf> <westminster-dir> public/data/documents.json

<constituicao.pdf>: https://www.executivaipb.com.br/site/constituicao/constituicao.pdf
<westminster-dir>: westminster-confession-of-faith.json, westminster-larger-catechism.json and
westminster-shorter-catechism.json in the format of github.com/GabriellAfonso/ipbcb-api
(server/features/doctrine/migrations/data).

Output: [{"id", "title", "short", "sections": [{"ref", "group", "title", "text"}]}]
"""

import json
import re
import sys
from pathlib import Path

from pypdf import PdfReader

LOWER = "a-zß-ÿ"
HEADING = re.compile(rf"(CAP[ÍI]TULO\s+[IVXLC]+\b[^{LOWER}]*?)(?=Art\.|SE[ÇC][ÃA]O|Se[çc][ãa]o|$)")
SECTION = re.compile(r"((?:SE[ÇC][ÃA]O|Se[çc][ãa]o)\s+\d+ª?\s*[-–][^§]*?:)\s*(?=Art\.)")
ARTICLE = re.compile(r"Art\.\s*(\d+)\s*[º°o]?\s*\.?\s*(?=[A-ZÀ-Þ§\"“(])")

# Parts of the PDF, in order: (id, title, short, text that starts the part).
PARTS = [
    ("ci-ipb", "Constituição da IPB", "CI/IPB", "CONSTITUIÇÃO DA IGREJA PRESBITERIANA DO BRASIL"),
    ("cd-ipb", "Código de Disciplina", "CD/IPB", "CÓDIGO DE DISCIPLINA"),
    ("pl-ipb", "Princípios de Liturgia", "PL/IPB", "PRINCÍPIOS DE LITURGIA:"),
    (None, None, None, "ESTATUTOS DA IGREJA PRESBITERIANA DO BRASIL"),
]


def pdf_text(path: Path) -> str:
    lines = "\n".join(p.extract_text() for p in PdfReader(str(path)).pages).splitlines()
    out = ""
    for line in lines:
        line = line.strip()
        if not line:
            continue
        # "preparar-" + "se": a word split at the end of the line.
        if out.endswith("-") and line[:1].islower():
            out += line
        else:
            out += (" " if out else "") + line
    return re.sub(r"\s+", " ", out)


SMALL = {"com", "que", "ou", "para", "por", "pela", "pelo", "da", "das", "de", "do", "dos", "e", "em", "na", "nas", "no", "nos", "a", "o", "ao", "aos", "à", "às"}


def clean_heading(h: str) -> str:
    h = re.sub(r"\s*[:\-–]\s*$", "", h.strip())
    h = re.sub(r"\s*[:\-–]\s*", " – ", h)
    h = re.sub(r"^(CAP[ÍI]TULO\s+[IVXLC]+)\s+(?!–)", r"\1 – ", h, flags=re.I)
    words = []
    for i, w in enumerate(h.split()):
        if re.fullmatch(r"[IVXLC]+", w):
            words.append(w)
        elif i and w.lower() in SMALL and words[-1] != "–":
            words.append(w.lower())
        else:
            words.append(w[:1].upper() + w[1:].lower())
    return " ".join(words)


def paragraphs(text: str) -> str:
    """Line breaks before §, "Parágrafo único" and lettered items, so slides split there."""
    text = re.sub(r"\s*(§\s*\d+º?\.?|Parágrafo único\.)", r"\n\1", text)
    text = re.sub(r"(?<=[.;:])\s*([a-z]\))\s*", r"\n\1 ", text)
    return text.strip()


def articles(text: str) -> list:
    tokens = []
    for m in re.finditer(rf"{HEADING.pattern}|{SECTION.pattern}|{ARTICLE.pattern}", text):
        tokens.append(m)
    sections, chapter, base, last, start, current = [], "", "", 0, None, None

    def close(end):
        nonlocal current
        if current is not None:
            current["text"] = paragraphs(text[start:end])
            sections.append(current)

    for m in tokens:
        if m.group(1) or m.group(2):
            close(m.start())
            current = None
            if m.group(1):
                chapter = clean_heading(m.group(1))
                base = chapter
            else:
                chapter = f"{base} · {clean_heading(re.sub(r'^Se[çc][ãa]o', 'Seção', m.group(2), flags=re.I))}"
            continue
        n = int(m.group(3))
        if n != last + 1:
            continue  # a reference to an article inside the text, not a new one
        close(m.start())
        last = n
        current = {"ref": f"Art. {n}", "group": chapter, "title": "", "text": ""}
        start = m.end()
    close(len(text))
    return sections


def constitution(pdf: Path) -> list:
    text = pdf_text(pdf)
    docs = []
    for i, (doc_id, title, short, marker) in enumerate(PARTS[:-1]):
        begin = text.index(marker)
        end = text.index(PARTS[i + 1][3], begin + len(marker))
        body = text[begin + len(marker) : end]
        docs.append({"id": doc_id, "title": title, "short": short, "sections": articles(body)})
    return docs


def westminster(folder: Path) -> list:
    conf = json.loads((folder / "westminster-confession-of-faith.json").read_text(encoding="utf-8"))
    larger = json.loads((folder / "westminster-larger-catechism.json").read_text(encoding="utf-8"))
    shorter = json.loads((folder / "westminster-shorter-catechism.json").read_text(encoding="utf-8"))
    return [
        {
            "id": "cfw",
            "title": "Confissão de Fé de Westminster",
            "short": "CFW",
            "sections": [
                {
                    "ref": f"{c['number']}.{p['number']}",
                    "group": f"Cap. {c['number']} – {clean_heading(c['title'])}",
                    "title": "",
                    "text": p["text"].strip(),
                }
                for c in conf["chapters"]
                for p in c["paragraphs"]
            ],
        },
        *[
            {
                "id": doc_id,
                "title": title,
                "short": short,
                "sections": [
                    {"ref": f"P. {q['number']}", "group": "", "title": q["question"].strip(), "text": q["answer"].strip()}
                    for q in data["questions"]
                ],
            }
            for doc_id, title, short, data in [
                ("bc", "Breve Catecismo de Westminster", "BC", shorter),
                ("cm", "Catecismo Maior de Westminster", "CM", larger),
            ]
        ],
    ]


def main() -> None:
    pdf, folder, target = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
    docs = constitution(pdf) + westminster(folder)
    target.write_text(json.dumps(docs, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    for d in docs:
        print(f"{d['short']}: {len(d['sections'])} sections")


if __name__ == "__main__":
    main()
