import { useState } from "react";
import { Briefcase, Code, Globe, Link2, UserRound } from "lucide-react";
import api from "../../api/axios";
import { getErrorMessage } from "../../api/errors";
import { Alert, Button, Card, Input, Textarea } from "../ui";
import SkillsInput from "./SkillsInput";
import ProjectsEditor from "./ProjectsEditor";

// Same limits and URL rule as PUT /api/profile
const MAX_SKILLS = 20;
const MAX_BIO_LENGTH = 1000;
const URL_FIELDS = [
  { name: "portfolioUrl", label: "Portfolio", icon: Globe, placeholder: "https://yourname.dev" },
  { name: "linkedinUrl", label: "LinkedIn", icon: Link2, placeholder: "https://linkedin.com/in/yourname" },
  { name: "githubUrl", label: "GitHub", icon: Code, placeholder: "https://github.com/yourname" },
];

// Empty clears the field; anything else must be an http(s) URL
const isValidUrl = (value) => {
  if (value === "") return true;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
};

let nextProjectKey = 0;
const createProject = (project = {}) => ({
  key: `project-${nextProjectKey++}`,
  name: project.name || "",
  description: project.description || "",
  link: project.link || "",
});

const toForm = (profile) => ({
  headline: profile.headline || "",
  skills: profile.skills || [],
  portfolioUrl: profile.portfolioUrl || "",
  linkedinUrl: profile.linkedinUrl || "",
  githubUrl: profile.githubUrl || "",
  bio: profile.bio || "",
  projects: (profile.projects || []).map(createProject),
});

const validate = (form) => {
  const errors = {};

  for (const { name, label } of URL_FIELDS) {
    if (!isValidUrl(form[name].trim())) errors[name] = `${label} must be a valid http(s) URL`;
  }

  if (form.bio.trim().length > MAX_BIO_LENGTH) {
    errors.bio = `Bio cannot exceed ${MAX_BIO_LENGTH} characters`;
  }

  if (form.skills.length > MAX_SKILLS) errors.skills = `You can add at most ${MAX_SKILLS} skills`;

  const projectErrors = {};
  form.projects.forEach((project, index) => {
    const found = {};
    if (!project.name.trim()) found.name = "Project name is required";
    if (!isValidUrl(project.link.trim())) found.link = "Link must be a valid http(s) URL";
    if (Object.keys(found).length > 0) projectErrors[index] = found;
  });
  if (Object.keys(projectErrors).length > 0) errors.projects = projectErrors;

  return errors;
};

const ProfileForm = ({ profile, onSaved }) => {
  const [form, setForm] = useState(() => toForm(profile));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null); // { type, message }

  const setField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setResult(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setResult(null);

    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      setResult({ type: "error", message: "Please fix the highlighted fields." });
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.put("/profile", {
        headline: form.headline.trim(),
        skills: form.skills,
        portfolioUrl: form.portfolioUrl.trim(),
        linkedinUrl: form.linkedinUrl.trim(),
        githubUrl: form.githubUrl.trim(),
        bio: form.bio.trim(),
        projects: form.projects.map(({ name, description, link }) => ({
          name: name.trim(),
          description: description.trim(),
          link: link.trim(),
        })),
      });
      setForm(toForm(data.profile));
      onSaved(data.profile);
      setResult({ type: "success", message: "Profile saved." });
    } catch (error) {
      setResult({ type: "error", message: getErrorMessage(error, "Could not save your profile") });
    } finally {
      setSaving(false);
    }
  };

  const bioLength = form.bio.length;

  return (
    <Card icon={UserRound} title="About you" description="Used to write your application emails.">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Input
          id="headline"
          label="Headline"
          icon={Briefcase}
          placeholder="e.g. Frontend developer, React and TypeScript"
          value={form.headline}
          onChange={(event) => setField("headline", event.target.value)}
        />

        <div>
          <SkillsInput
            skills={form.skills}
            max={MAX_SKILLS}
            onChange={(skills) => setField("skills", skills)}
          />
          {errors.skills && <p className="mt-1 text-sm text-red-700">{errors.skills}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {URL_FIELDS.map(({ name, label, icon, placeholder }) => (
            <Input
              key={name}
              id={name}
              label={label}
              type="url"
              icon={icon}
              placeholder={placeholder}
              value={form[name]}
              onChange={(event) => setField(name, event.target.value)}
              error={errors[name]}
            />
          ))}
        </div>

        <Textarea
          id="bio"
          label="Bio"
          hint={
            <span className={bioLength > MAX_BIO_LENGTH ? "text-red-700" : undefined}>
              {bioLength}/{MAX_BIO_LENGTH}
            </span>
          }
          rows={5}
          placeholder="Two or three lines about what you build and what you are looking for."
          value={form.bio}
          onChange={(event) => setField("bio", event.target.value)}
          error={errors.bio}
        />

        <ProjectsEditor
          projects={form.projects}
          errors={errors.projects}
          createProject={() => createProject()}
          onChange={(projects) => setField("projects", projects)}
        />

        {result && <Alert type={result.type}>{result.message}</Alert>}

        <div className="flex justify-end">
          <Button type="submit" variant="accent" loading={saving} loadingText="Saving…">
            Save profile
          </Button>
        </div>
      </form>
    </Card>
  );
};

export default ProfileForm;
