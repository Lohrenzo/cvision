"use client"
import { useId, useRef, useState } from "react"
import toast from "react-hot-toast"

import { TabsContent } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { FileArrowUpIcon } from "@phosphor-icons/react/ssr"

interface Props {
    cvFile: File | null
    setCvFile: React.Dispatch<React.SetStateAction<File | null>>
    setCvText: React.Dispatch<React.SetStateAction<string>>
}

type CvFileKind = "pdf" | "docx" | "doc" | "txt" | "unsupported"

const MAX_FILE_SIZE_MB = 5
const MAX_FILE_SIZE = MAX_FILE_SIZE_MB * 1024 * 1024

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

// Extensions first, then MIME types (some browsers give .docx an empty or generic type)
const ACCEPT = [".pdf", ".docx", ".txt", "application/pdf", DOCX_MIME, "text/plain"].join(",")

/**
 * Works out what kind of file was uploaded from its extension and MIME type.
 * The extension wins because file.type is unreliable for Office files on Windows.
 */
function getCvFileKind(file: File): CvFileKind {
    const extension = file.name.split(".").pop()?.toLowerCase()

    if (extension === "pdf" || file.type === "application/pdf") return "pdf"
    if (extension === "docx" || file.type === DOCX_MIME) return "docx"
    if (extension === "doc" || file.type === "application/msword") return "doc"
    if (extension === "txt" || file.type === "text/plain") return "txt"
    return "unsupported"
}

/**
 * Converts a PDF file to plain text
 * @param file - A File object (from input type="file")
 * @returns Text extracted from the PDF
 */
async function extractTextFromPDF(file: File): Promise<string> {
    const { GlobalWorkerOptions, getDocument } = await import("pdfjs-dist")

    // Let the bundler emit the worker from the installed package, so its version always matches
    GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString()

    const pdf = await getDocument({ data: await file.arrayBuffer() }).promise
    let fullText = ""

    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i)
        const content = await page.getTextContent()
        const strings = content.items.map((item: any) => item.str)
        fullText += strings.join(" ") + "\n\n"
    }

    return fullText.trim()
}

/**
 * Converts a Word (.docx) file to plain text
 * @param file - A File object (from input type="file")
 * @returns Text extracted from the document
 */
async function extractTextFromDocx(file: File): Promise<string> {
    // Loaded on demand so only users uploading Word files download it
    const mammoth = await import("mammoth")
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })
    return value.trim()
}

export default function CvUploader({ cvFile, setCvFile, setCvText }: Props) {
    const inputId = useId()
    const hintId = useId()
    const statusId = useId()
    const [error, setError] = useState<string | null>(null)
    const [isReading, setIsReading] = useState(false)

    const inputRef = useRef<HTMLInputElement>(null)
    // Counts dragenter/dragleave pairs: moving over child elements fires both on the box
    const dragDepth = useRef(0)
    const [isDragging, setIsDragging] = useState(false)

    const fail = (message: string) => {
        setError(message)
        toast.error(message)
        setCvFile(null)
        // Clear the input so choosing the same file again fires onChange
        if (inputRef.current) inputRef.current.value = ""
    }

    /**
     * Reads a PDF, Word (.docx) or text file, from the file picker or a drop,
     * and puts its text in the CV text state.
     */
    const processFile = async (file: File) => {
        setError(null)

        const kind = getCvFileKind(file)

        if (kind === "doc") {
            return fail("Older .doc files aren't supported. Please save your CV as .docx or PDF and try again.")
        }
        if (kind === "unsupported") {
            return fail("Please upload a PDF, Word (.docx) or TXT file.")
        }
        if (file.size > MAX_FILE_SIZE) {
            return fail(`That file is too large. The maximum size is ${MAX_FILE_SIZE_MB} MB.`)
        }

        setIsReading(true)
        try {
            let text: string
            if (kind === "pdf") text = await extractTextFromPDF(file)
            else if (kind === "docx") text = await extractTextFromDocx(file)
            else text = (await file.text()).trim()

            if (!text) {
                return fail(
                    "We couldn't find any text in that file. If it's a scanned document or an image, please paste your CV text instead.",
                )
            }

            setCvFile(file)
            setCvText(text)
            toast.success("CV uploaded")
        } catch (err) {
            console.error("Error processing file:", err)
            fail("We couldn't read that file. Please check it isn't corrupted or password-protected and try again.")
        } finally {
            setIsReading(false)
        }
    }

    const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0]
        if (file) processFile(file)
    }

    /** Only react to files being dragged (not selected text or links) */
    const hasFiles = (event: React.DragEvent) => event.dataTransfer.types.includes("Files")

    const handleDragEnter = (event: React.DragEvent) => {
        if (!hasFiles(event) || isReading) return
        event.preventDefault()
        dragDepth.current++
        setIsDragging(true)
    }

    const handleDragOver = (event: React.DragEvent) => {
        if (!hasFiles(event)) return
        // Without this the browser won't fire drop, and opens the file instead
        event.preventDefault()
        event.dataTransfer.dropEffect = isReading ? "none" : "copy"
    }

    const handleDragLeave = (event: React.DragEvent) => {
        if (!hasFiles(event)) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setIsDragging(false)
    }

    const handleDrop = (event: React.DragEvent) => {
        if (!hasFiles(event)) return
        event.preventDefault()
        dragDepth.current = 0
        setIsDragging(false)
        if (isReading) return

        const files = event.dataTransfer.files
        if (files.length > 1) {
            toast("Only one file can be uploaded, so the first one was used.")
        }
        if (files[0]) processFile(files[0])
    }

    return (
        <TabsContent value="upload" className="space-y-2">
            <div
                onDragEnter={handleDragEnter}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                    isDragging ? "border-primary bg-primary/5" : "border-input bg-background"
                }`}
            >
                <FileArrowUpIcon className="size-10 text-muted-foreground mx-auto mb-4" aria-hidden="true" />
                <div className="space-y-2">
                    <label htmlFor={inputId} className="block text-foreground">
                        {isDragging ? "Drop your CV to upload it" : "Upload your CV"}
                    </label>
                    <p id={hintId} className="text-sm text-muted-foreground">
                        Choose a file or drag it here. PDF, Word (.docx) or TXT, up to {MAX_FILE_SIZE_MB} MB
                    </p>
                    <Input
                        ref={inputRef}
                        id={inputId}
                        name="cv-file"
                        type="file"
                        accept={ACCEPT}
                        onChange={handleFileUpload}
                        disabled={isReading}
                        aria-describedby={`${hintId} ${statusId}`}
                        aria-invalid={error ? true : undefined}
                        className="h-auto py-2 file:mr-3 file:bg-primary file:text-primary-foreground file:border-0 file:rounded-md file:px-4 file:py-1.5"
                    />
                </div>
            </div>
            <div id={statusId} role="status" aria-live="polite" className="text-sm">
                {isReading && <p className="text-foreground/85">Reading your CV…</p>}
                {!isReading && error && <p className="text-danger">✗ {error}</p>}
                {!isReading && !error && cvFile && (
                    <p className="text-success">✓ File uploaded: {cvFile.name}</p>
                )}
            </div>
        </TabsContent>
    )
}
