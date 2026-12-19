"""CLI del agente.

    python -m domino.agent status
    python -m domino.agent eval [--task NOMBRE] [--case ID] [--demo] [--record] [--report RUTA]
    python -m domino.agent run TAREA '{"entrada": "..."}'
"""

import argparse
import json
import os
from pathlib import Path
import sys

from ..runtime import replay
from ..runtime.router import describe
from .evals import cases, score
from .loop import run
from .tasks import TASKS


def load_dotenv(path: Path) -> None:
    """Carga .env sin pisar variables ya definidas (las claves nunca se imprimen)."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        key, sep, value = line.strip().partition("=")
        if sep and key and not key.startswith("#"):
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m domino.agent")
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("status")
    evaluate = commands.add_parser("eval")
    evaluate.add_argument("--task", action="append", default=[], choices=sorted(TASKS))
    evaluate.add_argument("--case", action="append", default=[])
    evaluate.add_argument("--demo", action="store_true", help="solo los casos del recorrido de la demo")
    evaluate.add_argument("--record", action="store_true", help="llama a los modelos y graba las respuestas")
    evaluate.add_argument("--report", type=Path)
    single = commands.add_parser("run")
    single.add_argument("task", choices=sorted(TASKS))
    single.add_argument("inputs")
    args = parser.parse_args(argv)

    load_dotenv(replay.ROOT / ".env")
    if getattr(args, "record", False):
        os.environ.update(DEMO_REPLAY="0", AGENT_RECORD="1")

    if args.command == "status":
        print(json.dumps({"llm_mode": "replay" if replay.enabled() else "live", "models": describe()},
                         ensure_ascii=False, indent=2))
        return 0
    if args.command == "run":
        result = run(args.task, json.loads(args.inputs))
        print(json.dumps({"output": result.output, "trace": result.trace()}, ensure_ascii=False, indent=2))
        return 0 if result.status == "ok" else 1

    selected = [
        case for case in cases()
        if (not args.task or case.task in args.task) and (not args.case or case.id in args.case)
        and (not args.demo or case.demo)
    ]
    rows = []
    for case in selected:
        row = score(case, case.work())
        rows.append(row)
        mark = "OK " if row["passed"] else "FALLA"
        failed = [name for name, ok in row["checks"].items() if not ok]
        print(f"{mark} {row['id']:<28} {row['task']:<22} {row['provider'] or '-':<10} {row['model'] or '-':<34} "
              f"{row['source']:<13} pasos={row['steps']:<2} tok={row['tokens_in']}/{row['tokens_out']} "
              f"{row['latency_ms']} ms" + (f"  ✗ {', '.join(failed)}" if failed else "")
              + (f"  [{row['status']}: {' | '.join(row['errors'])[:160]}]" if row["status"] != "ok" else ""))
        sys.stdout.flush()
    passed = sum(row["passed"] for row in rows)
    print(f"\n{passed}/{len(rows)} casos aprobados · tokens {sum(r['tokens_in'] for r in rows)} entrada / "
          f"{sum(r['tokens_out'] for r in rows)} salida")
    if args.report:
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps({"passed": passed, "total": len(rows), "cases": rows},
                                          ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0 if passed == len(rows) else 1


if __name__ == "__main__":
    raise SystemExit(main())
