import { useCallback, useState } from "react";

export default function useResumeFormatting() {
  const [formatting, setFormatting] = useState({});
  const onFormattingChange = useCallback((fieldKey, changes) => {
    setFormatting((current) => ({
      ...current,
      fields: {
        ...(current.fields || {}),
        [fieldKey]: {
          ...(current.fields?.[fieldKey] || {}),
          ...changes,
        },
      },
    }));
  }, []);

  return { formatting, setFormatting, onFormattingChange };
}
