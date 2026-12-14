import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getRedirectPath } from "../components/ProtectedRoute";
import { getErrorMessage } from "../api/errors";
import AuthCard from "../components/AuthCard";
import { Lock, Mail, UserRound } from "lucide-react";
import { Alert, Button, Input, PasswordInput } from "../components/ui";

// Same rules as POST /api/auth/signup
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6;

const validate = ({ name, email, password }) => {
  const errors = {};
  if (!name.trim()) errors.name = "Name is required";

  if (!email.trim()) errors.email = "Email is required";
  else if (!EMAIL_REGEX.test(email.trim().toLowerCase())) {
    errors.email = "Please provide a valid email";
  }

  if (!password.trim()) errors.password = "Password is required";
  else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
  }
  return errors;
};

const Signup = () => {
  const { signup } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setServerError("");

    const found = validate(form);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await signup(form.name.trim(), form.email.trim(), form.password);
      navigate(getRedirectPath(location), { replace: true });
    } catch (error) {
      setServerError(getErrorMessage(error, "Could not create your account"));
      setSubmitting(false);
    }
  };

  return (
    <AuthCard
      title="Create your account"
      subtitle="Draft job applications from a screenshot."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-accent hover:text-accent-dark">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {serverError && <Alert type="error">{serverError}</Alert>}

        <Input
          id="name"
          name="name"
          label="Full name"
          icon={UserRound}
          placeholder="Asha Rao"
          autoComplete="name"
          value={form.name}
          onChange={handleChange}
          error={errors.name}
        />
        <Input
          id="email"
          name="email"
          type="email"
          label="Email"
          icon={Mail}
          placeholder="you@example.com"
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          error={errors.email}
        />
        <PasswordInput
          id="password"
          name="password"
          label="Password"
          icon={Lock}
          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          error={errors.password}
        />

        <Button type="submit" size="lg" loading={submitting} loadingText="Creating account…" className="w-full">
          Sign up
        </Button>
      </form>
    </AuthCard>
  );
};

export default Signup;
