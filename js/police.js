// Pure helpers for the Call-Police / guessing timeline.
// Timeline (all server time):  call.at --4s announcement--> guessing starts
//                              guessing ends at deadline = call.at + 4s + timer.
export const ANNOUNCE_MS = 4000;
export const GRACE_MS = 1500;       // host waits this long past the deadline before declaring "No Guess"

export const deadlineFor = (callAt, timerSec) => callAt + ANNOUNCE_MS + timerSec * 1000;
export const remainingMs = (deadline, now) => Math.max(0, deadline - now);

export function fmtClock(ms) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// 'reveal' | 'calling' | 'announce' | 'guessing' | 'judging' | 'result' | 'skipped'
export function roundPhase(round, now) {
  if (!round) return "none";
  if (round.skipped) return "skipped";
  if (round.result) return "result";
  if (!round.call) return "reveal";
  if (!round.police) return "calling";
  if (now < round.call.at + ANNOUNCE_MS) return "announce";
  if (round.guess || now >= round.police.deadline) return "judging";
  return "guessing";
}
