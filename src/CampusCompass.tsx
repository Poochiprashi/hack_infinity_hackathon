import React, { useState, useEffect, useRef } from 'react';
import { Upload, Send, BookOpen, AlertCircle, Loader2, FileText, Database, Trash2 } from 'lucide-react';

type DocChunk = {
  text: string;
  index: number;
  startWord: number;
  endWord: number;
};

type Doc = {
  id: number;
  name: string;
  type: string;
  size: number;
  chunks: DocChunk[];
  uploadedAt: string;
};

const CampusCompass: React.FC = () => {
  const [documents, setDocuments] = useState<Doc[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [processingDoc, setProcessingDoc] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'documents'>('chat');
  const [systemReady, setSystemReady] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    loadStoredData();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const loadStoredData = async () => {
    try {
      const docsRaw = localStorage.getItem('campus_docs') || '[]';
      const msgsRaw = localStorage.getItem('campus_messages') || '[]';
      const docs = JSON.parse(docsRaw);
      const msgs = JSON.parse(msgsRaw);
      if (docs && docs.length > 0) {
        setDocuments(docs);
        setSystemReady(true);
      }
      if (msgs && msgs.length > 0) {
        setMessages(msgs);
      } else {
        setMessages([{
          role: 'assistant',
          content: "Welcome to Campus Compass! 🎓 I'm your offline AI oracle for college documents. Upload documents to get started, then ask me anything!",
          timestamp: new Date().toISOString()
        }]);
      }
    } catch (error) {
      console.log('No stored data found, starting fresh');
      setMessages([{
        role: 'assistant',
        content: "Welcome to Campus Compass! 🎓 I'm your offline AI oracle for college documents. Upload documents to get started, then ask me anything!",
        timestamp: new Date().toISOString()
      }]);
    }
  };

  const saveData = async (docs: Doc[], msgs: any[]) => {
    try {
      localStorage.setItem('campus_docs', JSON.stringify(docs));
      localStorage.setItem('campus_messages', JSON.stringify(msgs));
    } catch (error) {
      console.error('Failed to save data:', error);
    }
  };

  const processDocument = async (file: File) => {
    setProcessingDoc(true);
    try {
      const text = await readFileContent(file);

      // Split into chunks
      const chunks = chunkText(text, 300);

      const newDoc: Doc = {
        id: Date.now(),
        name: file.name,
        type: file.type || 'text/plain',
        size: file.size,
        chunks,
        uploadedAt: new Date().toISOString()
      };

      const updatedDocs = [...documents, newDoc];
      setDocuments(updatedDocs);
      setSystemReady(true);
      await saveData(updatedDocs, messages);

      const successMsg = {
        role: 'assistant',
        content: `✅ Successfully processed "${file.name}"! Indexed ${chunks.length} chunks from this document.`,
        timestamp: new Date().toISOString()
      };

      const updatedMsgs = [...messages, successMsg];
      setMessages(updatedMsgs);
      await saveData(updatedDocs, updatedMsgs);

    } catch (error: any) {
      alert('Error processing document: ' + (error?.message || String(error)));
    } finally {
      setProcessingDoc(false);
    }
  };

  const readFileContent = async (file: File) => {
    return await file.text();
  };

  const chunkText = (text: string, chunkSize: number) => {
    const words = text.split(/\s+/);
    const chunks: DocChunk[] = [];

    for (let i = 0; i < words.length; i += chunkSize) {
      const chunk = words.slice(i, i + chunkSize).join(' ');
      chunks.push({
        text: chunk,
        index: chunks.length,
        startWord: i,
        endWord: Math.min(i + chunkSize, words.length)
      });
    }

    return chunks;
  };

  const semanticSearch = (query: string, topK = 3) => {
    const queryWords = query.toLowerCase().split(/\s+/);
    const results: { docName: string; chunk: DocChunk; score: number; text: string }[] = [];

    documents.forEach(doc => {
      doc.chunks.forEach(chunk => {
        const chunkText = chunk.text.toLowerCase();
        let score = 0;
        queryWords.forEach(word => {
          if (chunkText.includes(word)) score += 1;
        });
        if (score > 0) {
          results.push({
            docName: doc.name,
            chunk,
            score,
            text: chunk.text
          });
        }
      });
    });

    return results.sort((a, b) => b.score - a.score).slice(0, topK);
  };

  const buildAssistantReply = (question: string, relevantChunks: any[]) => {
    if (relevantChunks.length === 0) {
      return "❌ I couldn't find any relevant information in the uploaded documents to answer your question. Please try rephrasing or upload more documents.";
    }

    // Simple offline summarization: take top chunk texts and indicate source
    const lines = relevantChunks.map((r: any, i: number) => {
      const excerpt = r.text.length > 400 ? r.text.slice(0, 400) + '...' : r.text;
      return `Source: ${r.docName}\n${excerpt}`;
    });

    return `Based on the uploaded documents, here are the most relevant excerpts:\n\n${lines.join("\n\n---\n\n")}\n\n(These are exact excerpts — rephrase your question if you need a concise answer.)`;
  };

  const handleSendMessage = async () => {
    if (!input.trim() || loading) return;

    if (!systemReady) {
      alert('Please upload at least one document first!');
      return;
    }

    const userMessage = {
      role: 'user',
      content: input,
      timestamp: new Date().toISOString()
    };

    const updatedMsgs = [...messages, userMessage];
    setMessages(updatedMsgs);
    setInput('');
    setLoading(true);

    try {
      const relevantChunks = semanticSearch(input, 3);

      const assistantText = buildAssistantReply(input, relevantChunks);

      const assistantMsg = {
        role: 'assistant',
        content: assistantText,
        sources: relevantChunks.map((r: any) => r.docName),
        timestamp: new Date().toISOString()
      };

      const finalMsgs = [...updatedMsgs, assistantMsg];
      setMessages(finalMsgs);
      await saveData(documents, finalMsgs);

    } catch (error: any) {
      const errorMsg = {
        role: 'assistant',
        content: `❌ Error: ${(error?.message) || String(error)}. Please try again.`,
        timestamp: new Date().toISOString()
      };
      const finalMsgs = [...updatedMsgs, errorMsg];
      setMessages(finalMsgs);
      await saveData(documents, finalMsgs);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processDocument(file);
  };

  const deleteDocument = async (docId: number) => {
    const updatedDocs = documents.filter(d => d.id !== docId);
    setDocuments(updatedDocs);
    setSystemReady(updatedDocs.length > 0);
    await saveData(updatedDocs, messages);
  };

  const clearAllData = async () => {
    if (window.confirm('Are you sure you want to clear all documents and chat history?')) {
      try {
        localStorage.removeItem('campus_docs');
        localStorage.removeItem('campus_messages');
        setDocuments([]);
        setMessages([{
          role: 'assistant',
          content: "Welcome to Campus Compass! 🎓 I'm your offline AI oracle for college documents. Upload documents to get started, then ask me anything!",
          timestamp: new Date().toISOString()
        }]);
        setSystemReady(false);
      } catch (error) {
        console.error('Failed to clear data:', error);
      }
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50">
      <div className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="bg-gradient-to-br from-blue-600 to-indigo-600 p-2 rounded-lg">
                <BookOpen className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Campus Compass</h1>
                <p className="text-sm text-gray-600">Your offline AI Oracle for College Information</p>
              </div>
            </div>
            <div className="flex items-center space-x-4">
              <div className="flex items-center space-x-2 text-sm">
                <Database className="w-4 h-4 text-gray-500" />
                <span className="text-gray-600">{documents.length} docs indexed</span>
              </div>
              <button
                onClick={clearAllData}
                className="p-2 text-gray-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="Clear all data"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex space-x-2 mb-6">
          <button
            onClick={() => setActiveTab('chat')}
            className={`px-6 py-3 rounded-lg font-medium transition-all ${
              activeTab === 'chat' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-600 hover:bg-white/50'
            }`}
          >
            Chat Interface
          </button>
          <button
            onClick={() => setActiveTab('documents')}
            className={`px-6 py-3 rounded-lg font-medium transition-all ${
              activeTab === 'documents' ? 'bg-white text-blue-600 shadow-md' : 'text-gray-600 hover:bg-white/50'
            }`}
          >
            Document Management
          </button>
        </div>

        {activeTab === 'chat' && (
          <div className="bg-white rounded-xl shadow-lg overflow-hidden">
            {!systemReady && (
              <div className="bg-yellow-50 border-b border-yellow-200 px-4 py-3 flex items-center space-x-2">
                <AlertCircle className="w-5 h-5 text-yellow-600" />
                <p className="text-sm text-yellow-800">Upload documents to activate the AI oracle</p>
              </div>
            )}

            <div className="h-[500px] overflow-y-auto p-6 space-y-4">
              {messages.map((msg, idx) => (
                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-3xl rounded-2xl px-4 py-3 ${msg.role === 'user' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white' : 'bg-gray-100 text-gray-900'}`}>
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-gray-300">
                        <p className="text-xs text-gray-600">📚 Sources: {msg.sources.join(', ')}</p>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {loading && (
                <div className="flex justify-start">
                  <div className="bg-gray-100 rounded-2xl px-4 py-3 flex items-center space-x-2">
                    <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                    <p className="text-sm text-gray-600">Searching documents...</p>
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <div className="border-t border-gray-200 p-4 bg-gray-50">
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Ask anything about your college documents..."
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                  disabled={loading || !systemReady}
                />
                <button
                  onClick={handleSendMessage}
                  disabled={loading || !systemReady || !input.trim()}
                  className="px-6 py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-lg font-medium hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center space-x-2"
                >
                  <Send className="w-4 h-4" />
                  <span>Send</span>
                </button>
              </div>
              <p className="mt-2 text-xs text-gray-500">💡 Try: "What's the library fine policy?" or "When is registration deadline?"</p>
            </div>
          </div>
        )}

        {activeTab === 'documents' && (
          <div className="space-y-6">
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Upload Documents</h2>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-blue-500 transition-colors">
                <input
                  type="file"
                  id="file-upload"
                  onChange={handleFileUpload}
                  accept=".txt,.pdf,.doc,.docx"
                  className="hidden"
                  disabled={processingDoc}
                />
                <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center">
                  {processingDoc ? (
                    <>
                      <Loader2 className="w-12 h-12 text-blue-600 animate-spin mb-3" />
                      <p className="text-gray-600">Processing document...</p>
                    </>
                  ) : (
                    <>
                      <Upload className="w-12 h-12 text-gray-400 mb-3" />
                      <p className="text-gray-600 mb-1">Click to upload or drag and drop</p>
                      <p className="text-sm text-gray-500">TXT, PDF, DOC, DOCX (Note: This demo works best with .txt files)</p>
                    </>
                  )}
                </label>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-xl font-bold text-gray-900 mb-4">Indexed Documents ({documents.length})</h2>
              {documents.length === 0 ? (
                <div className="text-center py-12">
                  <FileText className="w-16 h-16 text-gray-300 mx-auto mb-3" />
                  <p className="text-gray-500">No documents uploaded yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {documents.map((doc) => (
                    <div key={doc.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors">
                      <div className="flex items-center space-x-3">
                        <FileText className="w-8 h-8 text-blue-600" />
                        <div>
                          <p className="font-medium text-gray-900">{doc.name}</p>
                          <p className="text-sm text-gray-500">{doc.chunks.length} chunks • {(doc.size / 1024).toFixed(1)} KB</p>
                        </div>
                      </div>
                      <button onClick={() => deleteDocument(doc.id)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 className="w-5 h-5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CampusCompass;
