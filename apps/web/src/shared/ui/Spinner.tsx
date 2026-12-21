import { useId, type SVGProps } from 'react';

export function Spinner(props: SVGProps<SVGSVGElement>) {
  const rawId = useId();
  const prefix = `bs_${rawId.replaceAll(/[^a-zA-Z0-9]/g, '')}_`;

  const a1 = `${prefix}a1`;
  const a2 = `${prefix}a2`;
  const a3 = `${prefix}a3`;
  const a4 = `${prefix}a4`;
  const b1 = `${prefix}b1`;
  const b2 = `${prefix}b2`;
  const b3 = `${prefix}b3`;
  const b4 = `${prefix}b4`;
  const c1 = `${prefix}c1`;
  const c2 = `${prefix}c2`;
  const c3 = `${prefix}c3`;
  const c4 = `${prefix}c4`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      aria-hidden="true"
      {...props}
    >
      <rect width="10" height="10" x="1" y="1" fill="currentColor" rx="1">
        <animate
          id={a1}
          fill="freeze"
          attributeName="x"
          begin={`0;${c4}.end`}
          dur="0.2s"
          values="1;13"
        />
        <animate
          id={a2}
          fill="freeze"
          attributeName="y"
          begin={`${c1}.end`}
          dur="0.2s"
          values="1;13"
        />
        <animate
          id={a3}
          fill="freeze"
          attributeName="x"
          begin={`${c2}.end`}
          dur="0.2s"
          values="13;1"
        />
        <animate
          id={a4}
          fill="freeze"
          attributeName="y"
          begin={`${c3}.end`}
          dur="0.2s"
          values="13;1"
        />
      </rect>
      <rect width="10" height="10" x="1" y="13" fill="currentColor" rx="1">
        <animate
          id={b1}
          fill="freeze"
          attributeName="y"
          begin={`${a1}.end`}
          dur="0.2s"
          values="13;1"
        />
        <animate
          id={b2}
          fill="freeze"
          attributeName="x"
          begin={`${a2}.end`}
          dur="0.2s"
          values="1;13"
        />
        <animate
          id={b3}
          fill="freeze"
          attributeName="y"
          begin={`${a3}.end`}
          dur="0.2s"
          values="1;13"
        />
        <animate
          id={b4}
          fill="freeze"
          attributeName="x"
          begin={`${a4}.end`}
          dur="0.2s"
          values="13;1"
        />
      </rect>
      <rect width="10" height="10" x="13" y="13" fill="currentColor" rx="1">
        <animate
          id={c1}
          fill="freeze"
          attributeName="x"
          begin={`${b1}.end`}
          dur="0.2s"
          values="13;1"
        />
        <animate
          id={c2}
          fill="freeze"
          attributeName="y"
          begin={`${b2}.end`}
          dur="0.2s"
          values="13;1"
        />
        <animate
          id={c3}
          fill="freeze"
          attributeName="x"
          begin={`${b3}.end`}
          dur="0.2s"
          values="1;13"
        />
        <animate
          id={c4}
          fill="freeze"
          attributeName="y"
          begin={`${b4}.end`}
          dur="0.2s"
          values="1;13"
        />
      </rect>
    </svg>
  );
}
