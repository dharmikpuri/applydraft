import { Link } from "react-router-dom";
import { PageHeader } from "../components/ui";

// Stand-in for pages that arrive in part 2
const Placeholder = ({ eyebrow, title, description }) => (
  <div>
    <PageHeader eyebrow={eyebrow} title={title} description={description} />
    <div className="rounded-lg border border-dashed border-line-strong px-6 py-16 text-center">
      <p className="font-serif text-xl text-ink">This page is being built next.</p>
      <p className="mt-2 text-sm text-muted">
        Meanwhile, make sure your profile, resume and Gmail are ready.
      </p>
      <Link
        to="/profile"
        className="mt-6 inline-block rounded-md border border-line-strong bg-white px-4 py-2 text-sm font-medium text-ink hover:bg-paper"
      >
        Open profile
      </Link>
    </div>
  </div>
);

export default Placeholder;
