import { focusControl } from './field-dom';

export interface SummaryProblem {
  controlId: string;
  message: string;
}

/** Shown for two or more problems. Each link moves focus to its field. */
export function ErrorSummary({ problems }: { problems: readonly SummaryProblem[] }) {
  if (problems.length < 2) return null;

  return (
    <div
      role="alert"
      className="rounded-control border border-danger-border bg-danger-soft px-4 py-3 text-danger-strong"
    >
      <p>
        <strong>{problems.length} fields need attention</strong>
      </p>
      <ul className="mt-1">
        {problems.map((problem) => (
          <li key={problem.controlId}>
            <a
              href={`#${problem.controlId}`}
              className="inline-block min-h-6 text-current underline"
              onClick={(event) => {
                // Focus, without writing a fragment into the address.
                event.preventDefault();
                focusControl(problem.controlId);
              }}
            >
              {problem.message}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
