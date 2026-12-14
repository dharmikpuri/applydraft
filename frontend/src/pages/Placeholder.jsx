import { Card } from "../components/ui";

// Stand-in for pages that arrive in part 2
const Placeholder = ({ title }) => (
  <div className="space-y-6">
    <h1 className="text-2xl font-semibold text-slate-900">{title}</h1>
    <Card>
      <p className="text-sm text-slate-600">Coming soon.</p>
    </Card>
  </div>
);

export default Placeholder;
