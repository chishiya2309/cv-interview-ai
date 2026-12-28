import { useState } from 'react';
import { Eye, EyeSlash } from '@phosphor-icons/react';

export function PasswordInput({
  className = 'border-[#D4D4D8] focus:border-[#059669]',
  wrapperClassName = '',
  ...props
}) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div className={`relative ${wrapperClassName}`.trim()}>
      <input
        {...props}
        type={isVisible ? 'text' : 'password'}
        className={`w-full rounded-[2px] border bg-white py-2 pl-3 pr-10 text-sm text-[#09090B] focus:outline-none [&::-ms-clear]:hidden [&::-ms-reveal]:hidden ${className}`.trim()}
      />
      <button
        type="button"
        onClick={() => setIsVisible((prev) => !prev)}
        aria-label={isVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
        aria-pressed={isVisible}
        className="absolute inset-y-0 right-0 flex items-center justify-center px-3 text-[#52525B] transition-colors hover:text-[#09090B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#059669]"
      >
        {isVisible ? (
          <EyeSlash size={18} aria-hidden="true" />
        ) : (
          <Eye size={18} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
