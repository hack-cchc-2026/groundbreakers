"""Private audit records and immutable source files in the project's Postgres database."""

from contextlib import contextmanager
from hashlib import sha256
import hmac
from secrets import token_urlsafe
from uuid import uuid4

from psycopg.types.json import Jsonb

from ..kb.db import connect

DDL = """
create table if not exists document_audit (
    id uuid primary key, project_id text not null, project_name text not null,
    token_hash text not null, created_at timestamptz not null default now()
);
create table if not exists document_audit_file (
    audit_id uuid not null references document_audit(id) on delete cascade,
    position integer not null, report jsonb not null, source bytea,
    approved jsonb, corrected bytea, approved_at timestamptz,
    primary key (audit_id, position)
);
"""


def token_hash(token):
    return sha256(token.encode()).hexdigest()


def save(project_id, project, documents):
    audit_id, token = uuid4(), token_urlsafe(32)
    with connect() as connection:
        connection.execute(DDL)
        connection.execute("insert into document_audit(id, project_id, project_name, token_hash) values (%s, %s, %s, %s)",
                           (audit_id, project_id, project, token_hash(token)))
        for index, (report, source) in enumerate(documents, 1):
            connection.execute("insert into document_audit_file(audit_id, position, report, source) values (%s, %s, %s, %s)",
                               (audit_id, index, Jsonb(report), source or None))
    return audit_id, token


@contextmanager
def review(audit_id, position, token, *, write=False):
    with connect() as connection:
        record = connection.execute("select project_name, created_at, token_hash from document_audit where id = %s",
                                    (audit_id,)).fetchone()
        if not record or not hmac.compare_digest(record["token_hash"], token_hash(token)):
            yield None, None
            return
        query = "select report, source, approved, corrected, approved_at from document_audit_file where audit_id = %s and position = %s"
        row = connection.execute(query + (" for update" if write else ""), (audit_id, position)).fetchone()
        if row:
            row.update(project=record["project_name"], created=record["created_at"])
        yield connection, row


def confirm(connection, audit_id, position, selected, corrected):
    connection.execute("""update document_audit_file set approved = %s, corrected = %s, approved_at = now()
                          where audit_id = %s and position = %s""",
                       (Jsonb(selected), corrected, audit_id, position))
