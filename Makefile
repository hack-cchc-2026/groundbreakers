PYTHON ?= python3
DEMO_URL ?= http://127.0.0.1:8000

.PHONY: api seed e2e mail-mcp

api:
	$(PYTHON) -m uvicorn --app-dir backend domino.api.main:app --host 127.0.0.1 --port 8000

seed:
	curl --fail --silent --show-error -X POST "$(DEMO_URL)/api/demo/reset"

e2e:
	$(PYTHON) -m unittest discover -s backend/tests -v

mail-mcp:
	PYTHONPATH=backend $(PYTHON) -m domino.notify.server
