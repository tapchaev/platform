"""Read the literal rows in a small MySQL training dump. Never interpret SQL."""
from hashlib import sha256
import re
import sys

# mysqldump writes a complete INSERT to one line, possibly with many tuples.
# Quoted commas, parentheses and semicolons are part of the value.
INSERT = re.compile(
    r'(?:INSERT(?:\s+IGNORE)?|REPLACE)\s+INTO\s+(?:`?saad_store_db`?\.)?'
    r'(?:`([\w-]+)`|(\w+))\s*(?:\(([^()]*)\)\s*)?VALUES\s*',
    re.I,
)
FIELD = re.compile(
    r"""\s*('(?:[^'\\]|\\.|'')*'|NULL|0x[0-9a-f]+|[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*([,)])\s*""",
    re.I,
)


def signature(text, columns):
    """Compare multisets. Unsupported or incomplete data must never yield a pass."""
    if not columns or '\0' in text:
        return None
    rows = []
    populated = set()
    comment = False
    for raw in text.split('\n'):
        line = raw.strip()
        if not line or line.startswith(('--', '#')):
            continue
        if comment or line.startswith('/*'):
            comment = '*/' not in line
            if not comment and line.partition('*/')[2].strip() not in ('', ';'):
                return None
            if re.search(r'/\*!\d*\s*(INSERT|REPLACE|UPDATE|DELETE|TRUNCATE)\b', line, re.I):
                return None
            continue
        if re.match(r'DROP\b', line, re.I):
            drop = re.fullmatch(r'DROP\s+TABLE\s+IF\s+EXISTS\s+`?([\w-]+)`?\s*;', line, re.I)
            if not drop or drop[1] in populated:
                return None
            continue
        if re.match(r'(UPDATE|DELETE|TRUNCATE|LOAD|CALL|USE)\b', line, re.I):
            return None
        if not re.match(r'(INSERT|REPLACE)\b', line, re.I):
            continue
        start = INSERT.match(line)
        if not start:
            return None
        table = start[1] or start[2]
        populated.add(table)
        expected = columns.get(table)
        if not expected:
            return None
        # A complete INSERT can name the columns in a different order.
        names = expected if start[3] is None else [x.strip().strip('`') for x in start[3].split(',')]
        if len(names) != len(expected) or set(names) != set(expected):
            return None
        order = [names.index(name) for name in expected]
        pos = start.end()
        while True:
            if line[pos:pos + 1] != '(':
                return None
            pos += 1
            fields = []
            while True:
                field = FIELD.match(line, pos)
                if not field:
                    return None
                fields.append(field[1])
                pos = field.end()
                if field[2] == ')':
                    break
            if len(fields) != len(order):
                return None
            record = [table] + [fields[i] for i in order]
            rows.append(sha256('\0'.join(record).encode()).digest())
            if len(rows) > 100000:
                return None
            if line[pos:pos + 1] == ';' and pos + 1 == len(line):
                break
            if line[pos:pos + 1] != ',':
                return None
            pos += 1
            while pos < len(line) and line[pos].isspace():
                pos += 1
    if comment:
        return None
    return sha256(b''.join(sorted(rows))).hexdigest()


if __name__ == '__main__':
    limit = 8 * 1024 * 1024
    data = sys.stdin.buffer.read(limit + 1)
    columns = {}
    for pair in sys.argv[1].splitlines():
        table, name = pair.split('\t')
        columns.setdefault(table, []).append(name)
    result = signature(data.decode('utf-8'), columns) if len(data) <= limit else None
    if result is None:
        sys.exit(1)
    print(result)
