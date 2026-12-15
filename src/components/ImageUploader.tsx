
import React, { useState, useRef } from 'react'
import { Image as ImageIcon, Upload, RefreshCw, X } from 'lucide-react'
import axios from 'axios'
import { useToast } from '../context/ToastContext'
import ImageCropperModal from './ImageCropperModal'
import { motion, AnimatePresence } from 'framer-motion'

interface ImageUploaderProps {
    currentImage?: string
    onUploadComplete: (url: string) => void
    aspect?: number
    cropShape?: 'rect' | 'round'
    label?: string
    description?: string
    className?: string
    variant?: 'default' | 'compact'
}

const ImageUploader: React.FC<ImageUploaderProps> = ({
    currentImage,
    onUploadComplete,
    aspect = 1,
    cropShape = 'rect',
    label,
    description,
    className = '',
    variant = 'default'
}) => {
    const toast = useToast()
    const fileInputRef = useRef<HTMLInputElement>(null)
    const [isUploading, setIsUploading] = useState(false)
    const [selectedImage, setSelectedImage] = useState<string | null>(null)
    const [isCropperOpen, setIsCropperOpen] = useState(false)

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0]
        if (file) {
            if (file.size > 8 * 1024 * 1024) {
                toast.error('Arquivo muito pesado. Máximo 8MB')
                return
            }

            const reader = new FileReader()
            reader.onload = () => {
                setSelectedImage(reader.result as string)
                setIsCropperOpen(true)
            }
            reader.readAsDataURL(file)
        }
    }

    const handleCropComplete = async (croppedBlob: Blob) => {
        setIsCropperOpen(false)
        setIsUploading(true)

        const formData = new FormData()
        formData.append('image', croppedBlob, 'image.jpg')

        try {
            const token = localStorage.getItem('token')
            const res = await axios.post('/api/upload/image', formData, {
                headers: {
                    'Content-Type': 'multipart/form-data',
                    Authorization: `Bearer ${token}`
                }
            })
            onUploadComplete(res.data.imageUrl)
            toast.success('Imagem processada!')
        } catch (error) {
            console.error('Upload failed:', error)
            toast.error('Falha no processamento')
        } finally {
            setIsUploading(false)
            setSelectedImage(null)
            if (fileInputRef.current) fileInputRef.current.value = ''
        }
    }

    if (variant === 'compact') {
        return (
            <div className={`relative group shrink-0 ${className}`}>
                <div className={`
                    relative overflow-hidden bg-rose-50/30 border border-gray-100 transition-all duration-300 shadow-sm
                    ${cropShape === 'round' ? 'rounded-full' : 'rounded-xl'}
                    ${currentImage ? 'hover:border-rose-400 hover:shadow-md' : 'border-dashed hover:border-rose-400 hover:bg-rose-50/50'}
                    w-full aspect-square flex items-center justify-center
                `}>
                    {isUploading ? (
                        <div className="flex items-center justify-center">
                            <RefreshCw className="w-6 h-6 text-rose-500 animate-spin" />
                        </div>
                    ) : currentImage ? (
                        <div className="w-full h-full relative overflow-hidden">
                            <img src={currentImage} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" alt="Preview" />
                            <div className="absolute inset-0 bg-rose-900/0 group-hover:bg-rose-900/40 transition-colors flex items-center justify-center">
                                <Upload className="text-white opacity-0 group-hover:opacity-100 transition-all transform translate-y-2 group-hover:translate-y-0" size={24} />
                            </div>
                        </div>
                    ) : (
                        <div className="relative w-full h-full flex flex-col items-center justify-center">
                            {/* Decorative Corners */}
                            <div className="absolute top-2 left-2 w-3 h-3 border-t-2 border-l-2 border-rose-400/30 rounded-tl-sm group-hover:border-rose-500 transition-colors" />
                            <div className="absolute top-2 right-2 w-3 h-3 border-t-2 border-r-2 border-rose-400/30 rounded-tr-sm group-hover:border-rose-500 transition-colors" />
                            <div className="absolute bottom-2 left-2 w-3 h-3 border-b-2 border-l-2 border-rose-400/30 rounded-bl-sm group-hover:border-rose-500 transition-colors" />
                            <div className="absolute bottom-2 right-2 w-3 h-3 border-b-2 border-r-2 border-rose-400/30 rounded-br-sm group-hover:border-rose-500 transition-colors" />

                            <div className="flex flex-col items-center gap-2 text-slate-500 group-hover:text-rose-500 transition-colors">
                                <Upload size={20} />
                                <span className="text-[9px] font-bold uppercase tracking-widest text-slate-600">Foto</span>
                            </div>
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute inset-0 z-10"
                        title="Selecionar imagem"
                    />
                </div>

                <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />

                <AnimatePresence>
                    {isCropperOpen && selectedImage && (
                        <ImageCropperModal
                            image={selectedImage}
                            aspect={aspect}
                            cropShape={cropShape}
                            onCropComplete={handleCropComplete}
                            onCancel={() => {
                                setIsCropperOpen(false)
                                setSelectedImage(null)
                            }}
                            title="Ajuste de Imagem"
                        />
                    )}
                </AnimatePresence>
            </div>
        )
    }

    return (
        <div className={`space-y-4 ${className}`}>
            {label && <label className="block text-[11px] font-bold text-gray-400 uppercase tracking-widest ml-1">{label}</label>}

            <div className="flex flex-col sm:flex-row items-center gap-8">
                <div className={`
                    relative group shrink-0 overflow-hidden bg-white border border-gray-100 shadow-xl
                    ${cropShape === 'round' ? 'rounded-full' : 'rounded-2xl'}
                    w-40 h-40 md:w-48 md:h-48 transition-all hover:shadow-2xl hover:border-rose-200
                `}>
                    {isUploading ? (
                        <div className="absolute inset-0 flex items-center justify-center bg-white/80 backdrop-blur-sm z-20">
                            <div className="flex flex-col items-center gap-3">
                                <RefreshCw className="w-8 h-8 text-rose-500 animate-spin" />
                                <span className="text-[10px] font-bold text-rose-500 uppercase tracking-[0.2em]">Enviando...</span>
                            </div>
                        </div>
                    ) : currentImage ? (
                        <img
                            src={currentImage}
                            alt="Main Preview"
                            className="w-full h-full object-cover transition-transform duration-1000 group-hover:scale-110"
                        />
                    ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-200 border-4 border-dashed border-gray-50 rounded-2xl bg-gray-50/30">
                            <ImageIcon size={40} strokeWidth={1.5} />
                            <span className="text-[10px] uppercase font-bold mt-4 tracking-widest text-gray-300">Sua Foto</span>
                        </div>
                    )}

                    <div
                        onClick={() => fileInputRef.current?.click()}
                        className="absolute inset-0 bg-rose-500/0 group-hover:bg-rose-500/60 opacity-0 group-hover:opacity-100 transition-all duration-300 flex items-center justify-center cursor-pointer z-10"
                    >
                        <div className="bg-white p-4 rounded-full text-rose-500 shadow-2xl scale-75 group-hover:scale-100 transition-transform">
                            <Upload size={28} />
                        </div>
                    </div>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-4">
                    <div className="space-y-1">
                        <h4 className="text-sm font-bold text-gray-900 tracking-tight">Foto do Produto</h4>
                        {description && <p className="text-xs text-gray-400 leading-relaxed max-w-[280px]">{description}</p>}
                    </div>

                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="h-11 px-8 bg-gray-900 text-white rounded-xl hover:bg-rose-500 transition-all font-bold text-xs uppercase tracking-widest shadow-lg shadow-gray-200 hover:shadow-rose-100 active:scale-95"
                    >
                        {currentImage ? 'Mudar Foto' : 'Selecionar Foto'}
                    </button>
                </div>
            </div>

            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" className="hidden" />

            <AnimatePresence>
                {isCropperOpen && selectedImage && (
                    <ImageCropperModal
                        image={selectedImage}
                        aspect={aspect}
                        cropShape={cropShape}
                        onCropComplete={handleCropComplete}
                        onCancel={() => {
                            setIsCropperOpen(false)
                            setSelectedImage(null)
                            if (fileInputRef.current) fileInputRef.current.value = ''
                        }}
                        title="Enquadramento Profissional"
                    />
                )}
            </AnimatePresence>
        </div>
    )
}

export default ImageUploader
