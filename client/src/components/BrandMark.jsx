export default function BrandMark({ className = 'w-7 h-7' }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M20 2L36 9.5V21.5C36 29.8 29.1 35.8 20 38.5C10.9 35.8 4 29.8 4 21.5V9.5L20 2Z"
        className="fill-[#264653] stroke-[#2A9D8F]"
        strokeWidth="2"
      />
      <path d="M15 13V26M20 11.5V26M25 13V26" stroke="#B4C6CC" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M14 13H26" stroke="#F4A261" strokeWidth="2" strokeLinecap="round" />
      <path d="M12 28.5H28" stroke="#E9C46A" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}
