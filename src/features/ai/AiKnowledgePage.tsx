import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookOpen, FileUp, RefreshCw, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { aiApi, type AiKnowledgeDocument } from '@/services/api'
import { getApiErrorMessage } from '@/lib/api-error'
import { EmptyState, PageHeader } from '@/components/layout/PageChrome'
import { Badge, Button, Card, CardContent, CardHeader, Input, Skeleton, Textarea } from '@/components/ui'

const DOC_TYPES = ['POLICY', 'SOP', 'FAQ', 'GUIDE', 'OTHER'] as const

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = reader.result as string
      resolve(result.includes(',') ? result.split(',')[1]! : result)
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

function formatWhen(iso?: string) {
  if (!iso) return ''
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return ''
  }
}

export function AiKnowledgePage() {
  const queryClient = useQueryClient()
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [title, setTitle] = useState('')
  const [docType, setDocType] = useState<string>('POLICY')
  const [content, setContent] = useState('')

  const docs = useQuery({
    queryKey: ['ai-knowledge', search],
    queryFn: () => aiApi.searchKnowledge(search || undefined),
  })

  const invalidate = () => void queryClient.invalidateQueries({ queryKey: ['ai-knowledge'] })

  const create = useMutation({
    mutationFn: () => aiApi.createKnowledge({ title: title.trim(), docType, content: content.trim() }),
    onSuccess: () => {
      toast.success('Knowledge document created')
      setTitle('')
      setContent('')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const upload = useMutation({
    mutationFn: (payload: { filename: string; contentBase64: string; docType?: string }) =>
      aiApi.uploadKnowledge(payload),
    onSuccess: () => {
      toast.success('File uploaded')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const remove = useMutation({
    mutationFn: (id: string) => aiApi.deleteKnowledge(id),
    onSuccess: () => {
      toast.success('Document deleted')
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const reindex = useMutation({
    mutationFn: () => aiApi.reindexKnowledge(),
    onSuccess: (res) => {
      toast.success(res.message || `Reindexed ${res.documentsReindexed} document(s)`)
      invalidate()
    },
    onError: (err) => toast.error(getApiErrorMessage(err)),
  })

  const rows = useMemo(() => docs.data ?? [], [docs.data])

  const onUpload = async (file: File | null) => {
    if (!file) return
    const allowed = /\.(txt|md|pdf)$/i.test(file.name)
    if (!allowed) {
      toast.error('Only .txt, .md, or .pdf files are supported')
      return
    }
    try {
      const contentBase64 = await fileToBase64(file)
      upload.mutate({ filename: file.name, contentBase64, docType })
    } catch {
      toast.error('Could not read file')
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Knowledge"
        subtitle="Documents used for RAG answers. Chunked and embedded for assistant citations — never mixes with invoices or stock."
        actions={
          <Button
            variant="outline"
            size="sm"
            className="cursor-pointer gap-1.5"
            disabled={reindex.isPending}
            onClick={() => reindex.mutate()}
          >
            <RefreshCw className={`size-3.5 ${reindex.isPending ? 'animate-spin' : ''}`} />
            Reindex
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <p className="text-sm font-semibold text-slate-800">Create document</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
            <select
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm text-slate-800 outline-none focus:border-teal-400"
              value={docType}
              onChange={(e) => setDocType(e.target.value)}
            >
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <Textarea
              placeholder="Content…"
              rows={6}
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
            <Button
              size="sm"
              className="cursor-pointer"
              disabled={create.isPending || !title.trim() || !content.trim()}
              onClick={() => create.mutate()}
            >
              Save document
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <p className="text-sm font-semibold text-slate-800">Upload file</p>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs leading-relaxed text-slate-500">
              Upload `.txt`, `.md`, or `.pdf`. Content is base64-encoded and stored as a knowledge document.
            </p>
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center transition hover:border-teal-300 hover:bg-teal-50/30">
              <FileUp className="size-5 text-teal-700" />
              <span className="text-sm font-medium text-slate-700">Choose file</span>
              <input
                type="file"
                accept=".txt,.md,.pdf,text/plain,text/markdown,application/pdf"
                className="hidden"
                disabled={upload.isPending}
                onChange={(e) => void onUpload(e.target.files?.[0] ?? null)}
              />
            </label>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="gap-3">
          <div className="flex items-center gap-2">
            <BookOpen className="size-4 text-teal-700" />
            <p className="text-sm font-semibold text-slate-800">Documents</p>
            <Badge variant="neutral">{docs.isLoading ? '…' : rows.length}</Badge>
          </div>
          <form
            className="flex w-full max-w-md gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              setSearch(query.trim())
            }}
          >
            <Input
              placeholder="Search knowledge…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <Button type="submit" size="sm" variant="outline" className="cursor-pointer gap-1.5 shrink-0">
              <Search className="size-3.5" />
              Search
            </Button>
          </form>
        </CardHeader>
        <CardContent className="space-y-2">
          {docs.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : null}
          {!docs.isLoading && !rows.length ? (
            <EmptyState
              title="No knowledge documents"
              description="Create or upload documents so the assistant can cite them in answers."
            />
          ) : null}
          {rows.map((doc: AiKnowledgeDocument) => (
            <div
              key={doc.id}
              className="flex flex-col gap-2 rounded-xl border border-slate-200/80 bg-slate-50/40 px-4 py-3 sm:flex-row sm:items-start sm:justify-between"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-slate-900">{doc.title}</p>
                  <Badge variant="outline">{doc.docType}</Badge>
                  {doc.chunkCount != null ? (
                    <span className="text-[11px] text-slate-400">{doc.chunkCount} chunks</span>
                  ) : null}
                </div>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                  {doc.content || '—'}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">Updated {formatWhen(doc.updatedAt)}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="cursor-pointer gap-1.5 shrink-0 text-rose-700 hover:bg-rose-50"
                disabled={remove.isPending}
                onClick={() => {
                  if (window.confirm(`Delete “${doc.title}”?`)) remove.mutate(doc.id)
                }}
              >
                <Trash2 className="size-3.5" />
                Delete
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
