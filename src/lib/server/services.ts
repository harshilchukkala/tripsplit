/**
 * Domain operations behind the API routes, grouped by area. Route handlers stay thin: they parse
 * input, call one of these inside writeTx (or directly for reads), and return the result.
 */
export { createTrip, deleteTrip, joinInstant, joinPreview, joinTrip, tripRevision, updateTrip } from "./trips";
export { addMember, removeMember, updateMember } from "./members";
export { deleteStop, insertStop, moveStop, setLeg, updateStop } from "./stops";
export { deleteExpense, insertSplits, saveExpense } from "./expenses";
export { deletePayment, recordPayment } from "./payments";
export { suggestForStop } from "./suggest";
