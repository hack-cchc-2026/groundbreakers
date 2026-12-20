PYTHON ?= python3
DEMO_URL ?= http://127.0.0.1:8000

.PHONY: api seed e2e mail-mcp agent-status agent-eval agent-record kb-load kb-check

# Carga .env sin pisar lo que venga en la línea de comandos (DEMO_REPLAY=1 make api).
api:
	PYTHONPATH=03_backend $(PYTHON) -m domino.api

seed:
	curl --fail --silent --show-error -X POST "$(DEMO_URL)/api/demo/reset"

e2e:
	KB_SOURCE=$${KB_SOURCE:-off} $(PYTHON) -m unittest discover -s 03_backend/tests -v

mail-mcp:
	PYTHONPATH=03_backend $(PYTHON) -m domino.notify.server

agent-status:
	PYTHONPATH=03_backend $(PYTHON) -m domino.agent status

# Reproduce la batería con las respuestas grabadas (sin red ni claves).
agent-eval:
	DEMO_REPLAY=1 PYTHONPATH=03_backend $(PYTHON) -m domino.agent eval

# Llama a Mistral y OpenRouter, puntúa cada caso y regraba las respuestas de la demo.
agent-record:
	PYTHONPATH=03_backend $(PYTHON) -m domino.agent eval --record --report 05_datos/demo/replay/eval-report.json

# Valida la base de conocimiento local (05_datos/kb_groundbreakers/, fuera de git) sin escribir.
kb-check:
	PYTHONPATH=03_backend $(PYTHON) -m domino.kb.load --dry-run

# Reemplaza la base de conocimiento en Neon (DATABASE_URL_UNPOOLED del .env) en una sola transacción.
kb-load:
	PYTHONPATH=03_backend $(PYTHON) -m domino.kb.load
