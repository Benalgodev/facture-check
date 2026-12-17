"""Verdicts de référence : applique le XSLT officiel avec SaxonC aux factures des tests.

Usage : npx vite-node scripts/exporter.ts /tmp/factures
        python scripts/reference.py EN16931-UBL-validation.xslt /tmp/factures > tests/verdicts-saxon.json
Nécessite : pip install saxonche
"""
import json
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

from saxonche import PySaxonProcessor

xslt, folder = sys.argv[1], Path(sys.argv[2])
with PySaxonProcessor(license=False) as saxon:
    rules = saxon.new_xslt30_processor().compile_stylesheet(stylesheet_file=xslt)
    verdicts = []
    for file in sorted(folder.glob("*.xml")):
        report = ET.fromstring(rules.transform_to_string(source_file=str(file)).encode())
        failed = report.iter("{http://purl.oclc.org/dsdl/svrl}failed-assert")
        verdicts.append(sorted(a.get("id") for a in failed))
print(json.dumps(verdicts))
