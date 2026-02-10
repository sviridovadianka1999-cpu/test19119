import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import Header from "../components/Header";
import { api, PostItem } from "../api";

export default function PostDetails() {
  const { id } = useParams();
  const [post, setPost] = useState<PostItem | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .getPost(id)
      .then((data) => {
        setPost(data);
        setStatus(null);
      })
      .catch(() => {
        setStatus("Не удалось загрузить пост.");
      });
  }, [id]);

  return (
    <div>
      <Header title="Пост" />
      <div className="container">
        {status && <div className="card">{status}</div>}
        {!status && !post && <div className="card">Загрузка...</div>}
        {post && (
          <div className="card post-details">
            <div className="hero-image">
              {post.imageUrl && <img src={post.imageUrl} alt={post.title} />}
            </div>
            <div className="title">{post.title}</div>
            <div className="post-date">{new Date(post.eventDate).toLocaleDateString("ru-RU")}</div>
            <div className="post-full">{post.body}</div>
            {post.buttonLabel && post.buttonUrl && (
              <a className="button block" href={post.buttonUrl} target="_blank" rel="noreferrer">
                {post.buttonLabel}
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
