PYTHON ?= python3
DEMO_URL ?= http://127.0.0.1:8000

.PHONY: api seed e2e mail-mcp agent-status agent-eval agent-record

# Carga .env sin pisar lo que venga en la línea de comandos (DEMO_REPLAY=1 make api).
api:
	PYTHONPATH=backend $(PYTHON) -m domino.api

seed:
	curl --fail --silent --show-error -X POST "$(DEMO_URL)/api/demo/reset"

e2e:
	$(PYTHON) -m unittest discover -s backend/tests -v

mail-mcp:
	PYTHONPATH=backend $(PYTHON) -m domino.notify.server

agent-status:
	PYTHONPATH=backend $(PYTHON) -m domino.agent status

# Reproduce la batería con las respuestas grabadas (sin red ni claves).
agent-eval:
	DEMO_REPLAY=1 PYTHONPATH=backend $(PYTHON) -m domino.agent eval

# Llama a Mistral y OpenRouter, puntúa cada caso y regraba las respuestas de la demo.
agent-record:
	PYTHONPATH=backend $(PYTHON) -m domino.agent eval --record --report datasets/demo/replay/eval-report.json
