import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
r = json.load(open(os.path.join(HERE, "w3b", "w3b-roster.json")))
print("closureCount", r["closureCount"])
print("verifyCount", r["verifyCount"], "auditCount", r["auditCount"])
print("allVerifySuccess", r["allVerifySuccess"], "allAuditSuccess", r["allAuditSuccess"])
print("anyAssumptionHit", r["anyAssumptionHit"])
print("failures", [x["file"] + ":" + x["subcommand"] for x in r["results"] if not x["success"]])
print("exitCodes", sorted({x["exitCode"] for x in r["results"]}))
print("verifyErrors", sorted({str(x["errors"]) for x in r["results"] if x["subcommand"] == "verify"}))
print("auditFindings", sorted({str(x["findings"]) for x in r["results"] if x["subcommand"] == "audit"}))
print(
    "resultLineMissing",
    [x["file"] + ":" + x["subcommand"] for x in r["results"] if not x["resultLinePresent"]],
)
print(
    "stagedAbsent",
    sorted({x["file"] for x in r["results"] if x["stagedIdentity"] == "ABSENT"}),
)
print("uniqueFiles", len({x["file"] for x in r["results"]}))
print("harnessPresent", r["harness"] in r["roster"])
print("assumptionHits", [x["assumptionScanHits"] for x in r["results"] if x["assumptionScanHits"]])
