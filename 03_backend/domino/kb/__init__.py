"""Base de conocimiento del agente: normativa comunal, entorno de mercado y parámetros de la demo.

Los datos viven en Neon (proyecto `groundbreakers`), no en el repositorio. `python -m domino.kb.load`
los carga desde una carpeta local (por defecto `05_datos/kb_groundbreakers/`, fuera de git) y las
herramientas del agente los consultan con `DATABASE_URL`. Cada registro guarda su fuente, su página o
URL y si es real, sintético o pendiente de validar con un mentor.
"""
