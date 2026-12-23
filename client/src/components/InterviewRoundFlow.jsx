import { Check, CircleDot, Clock3, X } from "lucide-react";
import { interviewRoundDateFormat } from "../lib/applicationDates";

export function InterviewRoundFlow({ rounds, currentRoundId, renderActions, renderOutcome, renderNotes }) {
  return (
    <ol className="application-rounds-list" role="list" aria-label="Interview round sequence">
      {rounds.map((round) => {
        const isCurrent = round.id === currentRoundId;
        const outcome = round.passed === true ? "Passed" : round.passed === false ? "Failed" : "Pending";
        const Marker = round.passed === true ? Check : round.passed === false ? X : isCurrent ? CircleDot : Clock3;
        return (
          <li
            key={round.id}
            className="application-rounds-item"
            data-outcome={outcome.toLowerCase()}
            aria-current={isCurrent ? "step" : undefined}
          >
            <span className="application-rounds-marker" aria-hidden="true"><Marker size={15} /></span>
            <div className="application-rounds-item-body">
              <div className="application-rounds-item-main">
                <div className="application-rounds-item-heading">
                  <strong>{round.stageName}</strong>
                  {renderOutcome?.(round, outcome.toLowerCase()) ?? <span className="application-rounds-outcome">{outcome}</span>}
                  {isCurrent && <span className="application-rounds-current">Current round</span>}
                </div>
                {(round.interviewDate || round.interviewer) && (
                  <div className="application-rounds-item-meta">
                    {round.interviewDate && <time dateTime={round.interviewDate}>{interviewRoundDateFormat.format(new Date(round.interviewDate))}</time>}
                    {round.interviewer && <span>{round.interviewer}</span>}
                  </div>
                )}
              </div>
              {renderActions?.(round, isCurrent)}
              {renderNotes ? renderNotes(round) : round.notes && <p className="application-rounds-notes">{round.notes}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
