"""NagarPulse Voice — Zero-Dependency Python + SQLite REST API & Web Server."""
import json
import os
import sqlite3
from datetime import datetime
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "nagarpulse.db"
SCHEMA_PATH = BASE_DIR / "schema.sql"


def get_conn():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with get_conn() as conn:
        if SCHEMA_PATH.exists():
            conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        conn.commit()


class NagarPulseHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def _send_json(self, payload, status=200):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self._send_json({"ok": True})

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json({"status": "ok", "database": "SQLite (nagarpulse.db)"})
            return

        if parsed.path == "/api/grievances":
            with get_conn() as conn:
                rows = conn.execute(
                    "SELECT id, reporter_name AS reporterName, location, description AS text, "
                    "category, urgency, department, sla, status, created_at AS timestamp "
                    "FROM grievances ORDER BY rowid DESC"
                ).fetchall()
            self._send_json([dict(r) for r in rows])
            return

        if parsed.path == "/api/cfpb":
            cfpb_file = BASE_DIR / "cfpb_dataset.json"
            if cfpb_file.exists():
                self._send_json(json.loads(cfpb_file.read_text(encoding="utf-8")))
            else:
                self._send_json({"samples": [], "totalRows": 0})
            return

        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0") or 0)
        raw = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        try:
            data = json.loads(raw)
        except json.JSONDecodeError:
            self._send_json({"error": "Invalid JSON body"}, status=400)
            return

        if parsed.path == "/api/grievances":
            text = (data.get("text") or "").strip()
            if not text:
                self._send_json({"error": "Grievance description is required"}, status=400)
                return

            with get_conn() as conn:
                count = conn.execute("SELECT COUNT(*) FROM grievances").fetchone()[0] + 1
                ticket_id = data.get("id") or f"PULSE-2026-{count:02d}"
                now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
                record = {
                    "id": ticket_id,
                    "reporterName": (data.get("reporterName") or "Citizen").strip() or "Citizen",
                    "location": (data.get("location") or "Not specified").strip() or "Not specified",
                    "text": text,
                    "category": data.get("category") or "General Civic",
                    "urgency": data.get("urgency") or "Medium",
                    "department": data.get("department") or "Municipal Citizen Facilitation Cell",
                    "sla": data.get("sla") or "Target SLA: Within 48-72 hours",
                    "status": data.get("status") or "Draft Ready",
                    "timestamp": now_str,
                }
                conn.execute(
                    "INSERT OR REPLACE INTO grievances (id, reporter_name, location, description, category, urgency, department, sla, status, created_at) "
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        record["id"],
                        record["reporterName"],
                        record["location"],
                        record["text"],
                        record["category"],
                        record["urgency"],
                        record["department"],
                        record["sla"],
                        record["status"],
                        record["timestamp"],
                    ),
                )
                conn.commit()
            self._send_json(record, status=201)
            return

        if parsed.path == "/api/grievances/seed":
            init_db()
            self._send_json({"seeded": True})
            return

        self._send_json({"error": "Not found"}, status=404)

    def do_PATCH(self):
        parsed = urlparse(self.path)
        if parsed.path.startswith("/api/grievances/"):
            ticket_id = parsed.path.split("/")[-1]
            with get_conn() as conn:
                row = conn.execute("SELECT status FROM grievances WHERE id = ?", (ticket_id,)).fetchone()
                if not row:
                    self._send_json({"error": "Ticket not found"}, status=404)
                    return
                new_status = "Draft Ready" if row["status"] == "Routed" else "Routed"
                conn.execute("UPDATE grievances SET status = ? WHERE id = ?", (new_status, ticket_id))
                conn.commit()
            self._send_json({"id": ticket_id, "status": new_status})
            return
        self._send_json({"error": "Not found"}, status=404)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/grievances":
            with get_conn() as conn:
                conn.execute("DELETE FROM grievances")
                conn.commit()
            self._send_json({"cleared": True})
            return
        if parsed.path.startswith("/api/grievances/"):
            ticket_id = parsed.path.split("/")[-1]
            with get_conn() as conn:
                conn.execute("DELETE FROM grievances WHERE id = ?", (ticket_id,))
                conn.commit()
            self._send_json({"deleted": ticket_id})
            return
        self._send_json({"error": "Not found"}, status=404)


if __name__ == "__main__":
    init_db()
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), NagarPulseHandler)
    print(f"NagarPulse Voice SQLite API + Web Server running at http://127.0.0.1:{port}")
    server.serve_forever()
