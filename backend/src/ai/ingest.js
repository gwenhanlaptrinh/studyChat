// Xử lý tài liệu: đọc file -> cắt nhỏ (chunk) -> embedding -> lưu vào ChromaDB
import fs from 'fs/promises';
import path from 'path';
import pdfParse from 'pdf-parse/lib/pdf-parse.js'; // import trực tiếp để tránh lỗi file test của pdf-parse
import mammoth from 'mammoth';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { query } from '../config/db.js';
import { embedTexts } from './gemini.js';
import { addChunks, deleteByDocument } from './vectorStore.js';

/** Trích xuất văn bản. Trả về mảng trang: [{page, text}] (DOCX/TXT coi như 1 trang) */
export async function extractPages(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    const pages = [];
    const buffer = await fs.readFile(filePath);
    await pdfParse(buffer, {
      // pdf-parse gọi hàm này lần lượt cho từng trang -> giữ được số trang để trích dẫn
      pagerender: async (pageData) => {
        const content = await pageData.getTextContent();
        let lastY;
        let text = '';
        for (const item of content.items) {
          text += lastY === item.transform[5] || lastY === undefined ? item.str : '\n' + item.str;
          lastY = item.transform[5];
        }
        pages.push({ page: pages.length + 1, text });
        return text;
      },
    });
    return pages;
  }
  if (ext === '.docx') {
    const { value } = await mammoth.extractRawText({ path: filePath });
    return [{ page: 0, text: value }];
  }
  if (ext === '.txt' || ext === '.md') {
    return [{ page: 0, text: await fs.readFile(filePath, 'utf8') }];
  }
  throw new Error('Chỉ hỗ trợ PDF, DOCX, TXT');
}

const splitter = new RecursiveCharacterTextSplitter({ chunkSize: 1000, chunkOverlap: 150 });

/** Xử lý một tài liệu trong bảng documents (chạy nền, không chặn request) */
export async function ingestDocument(documentId) {
  const [doc] = await query('SELECT * FROM documents WHERE id = ?', [documentId]);
  if (!doc) return;
  try {
    await query("UPDATE documents SET status='processing', error_message=NULL WHERE id=?", [documentId]);
    await deleteByDocument(documentId).catch(() => {}); // xóa dữ liệu cũ nếu xử lý lại

    const pages = await extractPages(doc.file_path);
    const chunks = [];
    for (const p of pages) {
      const clean = p.text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      if (!clean) continue;
      const parts = await splitter.splitText(clean);
      parts.forEach((t) => chunks.push({ text: t, page: p.page }));
    }
    if (chunks.length === 0) throw new Error('Không đọc được chữ trong file (có thể là PDF scan ảnh)');

    const embeddings = await embedTexts(chunks.map((c) => c.text), 'RETRIEVAL_DOCUMENT');
    await addChunks(
      chunks.map((c, i) => ({
        id: `doc${documentId}_${i}`,
        text: c.text,
        embedding: embeddings[i],
        metadata: { document_id: Number(documentId), title: doc.title, page: c.page, chunk: i },
      }))
    );
    await query("UPDATE documents SET status='ready', chunk_count=? WHERE id=?", [chunks.length, documentId]);
    console.log(`[ingest] Tài liệu #${documentId}: ${chunks.length} chunks`);
  } catch (err) {
    console.error('[ingest] lỗi', err);
    await query("UPDATE documents SET status='failed', error_message=? WHERE id=?", [
      String(err.message || err).slice(0, 1000),
      documentId,
    ]);
  }
}
