import { useEffect, useState } from "react";
import Header from "../components/Header";
import { api, PostItem } from "../api";
import { Link } from "react-router-dom";

export default function Posts() {
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getPosts()
      .then(setPosts)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <Header title="Лента" />
      <div className="container">
        {loading && <div className="card">Загрузка...</div>}
        {!loading && posts.length === 0 && <div className="card">Пока нет новых анонсов.</div>}
        <div className="post-feed">
          {posts.map((post) => (
            <Link key={post.id} to={`/posts/${post.id}`} className="card hero-post pressable-card">
              <div className="hero-image">
                {post.imageUrl && <img src={post.imageUrl} alt={post.title} />}
              </div>
              <div className="hero-body">
                <div className="post-title">{post.title}</div>
                <div className="post-excerpt">{post.body}</div>
                <div className="post-date">{new Date(post.eventDate).toLocaleDateString("ru-RU")}</div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
