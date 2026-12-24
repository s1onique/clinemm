import { planIdentityKey as planDigest, type RevisionConditionalEdit } from "../../../../apps/vscode/src/sdk/revision-conditional-editor-mutation"
const base: RevisionConditionalEdit = { startLine: 0, startCharacter: 0, endLine: 0, endCharacter: 0, newText: "" }
const a: RevisionConditionalEdit[] = [{ ...base, newText: "\uD800" }]
const b: RevisionConditionalEdit[] = [{ ...base, newText: "\uD801" }]
const da = planDigest(a)
const db = planDigest(b)
const c: RevisionConditionalEdit[] = [{ ...base, newText: "\uD83D\uDE00" }]
const dc = planDigest(c)
const collision = da.key === db.key
const astralDiffers = dc.key !== da.key
const samePlanSameDigest = planDigest(a).key === da.key
console.log("A code unit:", a[0].newText.charCodeAt(0).toString(16))
console.log("B code unit:", b[0].newText.charCodeAt(0).toString(16))
console.log("digestA", da.key)
console.log("digestB", db.key)
console.log("collision", collision)
console.log("astralDigest", dc.key)
console.log("astralDiffers", astralDiffers)
console.log("samePlanSameDigest", samePlanSameDigest)
