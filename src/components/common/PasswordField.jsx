import { useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import TextField from './TextField.jsx';

/** Password input with a show/hide toggle. */
export default function PasswordField(props) {
  const [visible, setVisible] = useState(false);
  const Toggle = visible ? EyeOff : Eye;

  return (
    <TextField
      icon={Lock}
      ltr
      {...props}
      type={visible ? 'text' : 'password'}
      endAdornment={
        <button
          type="button"
          className="icon-btn"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          aria-pressed={visible}
        >
          <Toggle size={20} aria-hidden="true" />
        </button>
      }
    />
  );
}
