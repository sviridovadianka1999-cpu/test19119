import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";

type HeaderProps = {
  title: string;
  rightSlot?: ReactNode;
};

export default function Header({ title, rightSlot }: HeaderProps) {
  const navigate = useNavigate();
  return (
    <header className="header">
      <button className="button secondary" onClick={() => navigate(-1)}>
        Назад
      </button>
      <div className="title">{title}</div>
      <div style={{ marginLeft: "auto" }}>{rightSlot}</div>
    </header>
  );
}
