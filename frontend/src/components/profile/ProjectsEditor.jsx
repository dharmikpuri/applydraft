import { Button, Input, Textarea } from "../ui";

// List of projects with add/remove. Each project carries a client-only `key` for React.
const ProjectsEditor = ({ projects, errors = {}, onChange, createProject }) => {
  const updateProject = (key, field, value) => {
    onChange(projects.map((project) => (project.key === key ? { ...project, [field]: value } : project)));
  };

  const removeProject = (key) => {
    onChange(projects.filter((project) => project.key !== key));
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-sm font-medium text-slate-700">Projects</span>
        <Button variant="secondary" onClick={() => onChange([...projects, createProject()])}>
          Add project
        </Button>
      </div>

      {projects.length === 0 ? (
        <p className="text-sm text-slate-500">No projects yet.</p>
      ) : (
        <ul className="space-y-4">
          {projects.map((project, index) => {
            const projectErrors = errors[index] || {};
            return (
              <li key={project.key} className="rounded-lg border border-slate-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-sm font-medium text-slate-600">Project {index + 1}</span>
                  <Button variant="danger" onClick={() => removeProject(project.key)}>
                    Remove
                  </Button>
                </div>
                <div className="space-y-3">
                  <Input
                    id={`project-${project.key}-name`}
                    label="Name"
                    value={project.name}
                    onChange={(event) => updateProject(project.key, "name", event.target.value)}
                    error={projectErrors.name}
                  />
                  <Textarea
                    id={`project-${project.key}-description`}
                    label="Description"
                    rows={2}
                    value={project.description}
                    onChange={(event) => updateProject(project.key, "description", event.target.value)}
                  />
                  <Input
                    id={`project-${project.key}-link`}
                    label="Link"
                    type="url"
                    placeholder="https://"
                    value={project.link}
                    onChange={(event) => updateProject(project.key, "link", event.target.value)}
                    error={projectErrors.link}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default ProjectsEditor;
