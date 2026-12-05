import { useCallback, useMemo, useRef, useState } from 'react';

/**
 * Small form helper.
 * - `validate(values)` must be a stable function returning { field: message }
 *   with keys in the same order as the fields appear on screen.
 * - Errors show after a field is blurred or after the first submit attempt.
 * - `handleSubmit` ignores clicks while a submit is running (no duplicates).
 * - `setServerErrors` lets the page attach backend messages to fields.
 */
export function useForm({ initialValues, validate }) {
  const [values, setValues] = useState(initialValues);
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const errors = useMemo(() => validate(values), [validate, values]);

  const visibleErrors = useMemo(() => {
    const out = {};
    Object.keys({ ...errors, ...serverErrors }).forEach((name) => {
      const message = serverErrors[name] ?? (touched[name] || submitted ? errors[name] : undefined);
      if (message) out[name] = message;
    });
    return out;
  }, [errors, serverErrors, touched, submitted]);

  const setValue = useCallback((name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setServerErrors((prev) => {
      if (!prev[name]) return prev;
      const { [name]: _removed, ...rest } = prev;
      return rest;
    });
  }, []);

  const handleChange = useCallback(
    (event) => {
      const { name, type, value, checked } = event.target;
      setValue(name, type === 'checkbox' ? checked : value);
    },
    [setValue],
  );

  const handleBlur = useCallback((event) => {
    const { name } = event.target;
    setTouched((prev) => (prev[name] ? prev : { ...prev, [name]: true }));
  }, []);

  const handleSubmit = useCallback(
    (onValid) => async (event) => {
      event.preventDefault();
      if (submittingRef.current) return;

      setSubmitted(true);
      const names = Object.keys(errors);
      if (names.length > 0) {
        const field = event.currentTarget.elements.namedItem(names[0]);
        const target = field instanceof RadioNodeList ? field[0] : field;
        target?.focus?.();
        return;
      }

      submittingRef.current = true;
      setIsSubmitting(true);
      try {
        await onValid(values);
      } finally {
        submittingRef.current = false;
        setIsSubmitting(false);
      }
    },
    [errors, values],
  );

  return { values, errors: visibleErrors, isSubmitting, handleChange, handleBlur, handleSubmit, setValue, setServerErrors };
}
