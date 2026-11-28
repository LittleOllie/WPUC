type Props = {
  text: string;
};

export function RainbowWord({ text }: Props) {
  return (
    <span className="ch-rainbow-word">
      {[...text].map((char, index) => (
        <span key={`${char}-${index}`}>{char}</span>
      ))}
    </span>
  );
}