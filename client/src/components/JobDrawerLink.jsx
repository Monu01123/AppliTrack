import { Link, useLocation } from "react-router-dom";

export function JobDrawerLink({ applicationId, roundId, prep = false, children, className }) {
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  params.set("job", applicationId);
  if (roundId) params.set("round", roundId);
  else params.delete("round");
  if (prep) params.set("prep", "1");
  else params.delete("prep");

  return <Link to={{ pathname, search: params.toString() }} preventScrollReset className={className}>{children}</Link>;
}
