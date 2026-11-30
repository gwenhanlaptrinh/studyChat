// Kết nối ChromaDB (Vector Database)
import { ChromaClient } from 'chromadb';
import dotenv from 'dotenv';
dotenv.config();

const client = new ChromaClient({
  host: process.env.CHROMA_HOST || 'localhost',
  port: Number(process.env.CHROMA_PORT || 8000),
});
const NAME = process.env.CHROMA_COLLECTION || 'studychat_docs';

let collectionPromise = null;
function getCollection() {
  // Embedding do ta tự tính bằng Gemini nên không truyền embeddingFunction
  if (!collectionPromise) {
    collectionPromise = client.getOrCreateCollection({ name: NAME }).catch((e) => {
      collectionPromise = null;
      throw e;
    });
  }
  return collectionPromise;
}

/** Lưu các đoạn (chunk) vào Chroma. items: [{id, text, embedding, metadata}] */
export async function addChunks(items) {
  const col = await getCollection();
  const BATCH = 200;
  for (let i = 0; i < items.length; i += BATCH) {
    const b = items.slice(i, i + BATCH);
    await col.add({
      ids: b.map((x) => x.id),
      documents: b.map((x) => x.text),
      embeddings: b.map((x) => x.embedding),
      metadatas: b.map((x) => x.metadata),
    });
  }
}

/** Xóa toàn bộ chunk của một tài liệu */
export async function deleteByDocument(documentId) {
  const col = await getCollection();
  await col.delete({ where: { document_id: Number(documentId) } });
}

/** Tìm k đoạn gần nghĩa nhất với vector câu hỏi */
export async function search(queryEmbedding, k = 5) {
  const col = await getCollection();
  const res = await col.query({ queryEmbeddings: [queryEmbedding], nResults: k });
  const docs = res.documents?.[0] || [];
  return docs.map((text, i) => ({
    text,
    metadata: res.metadatas?.[0]?.[i] || {},
    distance: res.distances?.[0]?.[i],
  }));
}

export async function countChunks() {
  try {
    const col = await getCollection();
    return await col.count();
  } catch {
    return null;
  }
}
