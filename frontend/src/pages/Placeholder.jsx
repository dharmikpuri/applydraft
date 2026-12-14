import { Link } from "react-router-dom";
import { EmptyState, PageHeader } from "../components/ui";

// Stand-in for pages that arrive in part 2
const Placeholder = ({ icon, eyebrow, title, description }) => (
  <div>
    <PageHeader eyebrow={eyebrow} title={title} description={description} />
    <EmptyState
      icon={icon}
      title="This page is being built next"
      text="Meanwhile, make sure your profile, resume and Gmail are ready so your first draft is good."
      action={
        <Link
          to="/profile"
          className="inline-flex items-center rounded-lg border border-line-strong bg-white px-4 py-2 text-sm font-medium text-ink shadow-sm hover:bg-paper"
        >
          Finish setup
        </Link>
      }
    />
  </div>
);

export default Placeholder;
