/** zod option: one message for a missing value, another for a value of the wrong type. */
export const missingOrInvalid = (missing, invalid) => ({
  error: (issue) => (issue.input === undefined ? missing : invalid),
});
