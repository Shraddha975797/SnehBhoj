import { useCallback, useState } from 'react';
import { hasErrors } from '../utils/validators';

// Shared form logic: controlled values, validation, async submit and server errors.
//   validate(values)  -> { field: translationKey }
//   toPayload(values) -> object passed to onSubmit
//   onSubmit(payload) -> async; a thrown error is shown by the form
export default function useFormState({ initialValues, validate, toPayload = (v) => v, onSubmit, resetOnSuccess = false }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const setFields = useCallback((patch) => {
    setValues((current) => ({ ...current, ...patch }));
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !(key in patch))));
  }, []);

  const handleChange = useCallback(
    (event) => {
      const { name, value, type, checked } = event.target;
      setFields({ [name]: type === 'checkbox' ? checked : value });
    },
    [setFields],
  );

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (hasErrors(found)) return;
    setSaving(true);
    setSubmitError(null);
    try {
      await onSubmit(toPayload(values));
      if (resetOnSuccess) {
        setValues(initialValues);
        setErrors({});
      }
    } catch (error) {
      setSubmitError(error);
    } finally {
      setSaving(false);
    }
  };

  return { values, errors, saving, submitError, handleChange, handleSubmit, setFields };
}
