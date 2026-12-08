import { useRef, useEffect } from 'react';

export default function OTPInput({ value, onChange, length = 6, disabled = false }) {
  const inputsRef = useRef([]);

  // value is a string like "123456"
  const digits = value.padEnd(length, ' ').split('').slice(0, length);

  useEffect(() => {
    // Auto-focus first empty input on mount
    if (!value) {
      inputsRef.current[0]?.focus();
    }
  }, []);

  const updateDigit = (index, digit) => {
    const newDigits = [...digits];
    newDigits[index] = digit;
    onChange(newDigits.map((d) => (d === ' ' ? '' : d)).join(''));
  };

  const handleChange = (index, e) => {
    const val = e.target.value.replace(/\D/g, '');
    if (!val) {
      updateDigit(index, '');
      return;
    }

    if (val.length > 1) {
      // Paste within a single input
      const pasted = val.slice(0, length - index);
      const newDigits = [...digits];
      for (let i = 0; i < pasted.length; i++) {
        newDigits[index + i] = pasted[i];
      }
      onChange(newDigits.map((d) => (d === ' ' ? '' : d)).join(''));
      const next = Math.min(index + pasted.length, length - 1);
      inputsRef.current[next]?.focus();
      return;
    }

    updateDigit(index, val);
    if (index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace') {
      if (digits[index] && digits[index] !== ' ') {
        updateDigit(index, '');
        e.preventDefault();
      } else if (index > 0) {
        updateDigit(index - 1, '');
        inputsRef.current[index - 1]?.focus();
        e.preventDefault();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      inputsRef.current[index + 1]?.focus();
    }
  };

  const handlePaste = (index, e) => {
    e.preventDefault();
    const pasted = (e.clipboardData.getData('text') || '').replace(/\D/g, '');
    if (!pasted) return;

    const newDigits = [...digits];
    const start = pasted.length === length ? 0 : index;
    for (let i = 0; i < pasted.length && start + i < length; i++) {
      newDigits[start + i] = pasted[i];
    }
    onChange(newDigits.map((d) => (d === ' ' ? '' : d)).join(''));

    const next = Math.min(start + pasted.length, length - 1);
    inputsRef.current[next]?.focus();
  };

  return (
    <div className="flex gap-2 justify-center">
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => (inputsRef.current[i] = el)}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={digits[i] === ' ' ? '' : digits[i]}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          disabled={disabled}
          className="w-12 h-14 text-center text-2xl font-semibold border-2 border-gray-300 rounded-lg focus:outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-200 transition disabled:bg-gray-100"
        />
      ))}
    </div>
  );
}