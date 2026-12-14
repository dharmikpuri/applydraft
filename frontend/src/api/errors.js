// Turns an axios error into a message we can show the user
export const getErrorMessage = (error, fallback = "Something went wrong") => {
  const message = error?.response?.data?.message;
  if (typeof message === "string" && message) return message;
  if (error?.request && !error?.response) return "Can't reach the server. Please try again.";
  return fallback;
};
