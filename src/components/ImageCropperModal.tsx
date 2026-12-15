
import React, { useState, useCallback } from 'react'
import Cropper, { Point, Area } from 'react-easy-crop'
import { X, Check } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import getCroppedImg from '../utils/cropImage'

interface ImageCropperModalProps {
    image: string
    onCropComplete: (croppedImage: Blob) => void
    onCancel: () => void
    aspect?: number
    cropShape?: 'rect' | 'round'
    title?: string
}

const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
    image,
    onCropComplete,
    onCancel,
    aspect = 1,
    cropShape = 'rect',
    title = 'Ajustar Imagem'
}) => {
    const [crop, setCrop] = useState<Point>({ x: 0, y: 0 })
    const [zoom, setZoom] = useState(1)
    const [croppedAreaPixels, setCroppedAreaPixels] = useState<Area | null>(null)

    const onCropChange = (crop: Point) => {
        setCrop(crop)
    }

    const onZoomChange = (zoom: number) => {
        setZoom(zoom)
    }

    const onCropCompleteInternal = useCallback((_croppedArea: Area, croppedAreaPixels: Area) => {
        setCroppedAreaPixels(croppedAreaPixels)
    }, [])

    const handleCrop = async () => {
        try {
            if (croppedAreaPixels) {
                const croppedImage = await getCroppedImg(image, croppedAreaPixels)
                if (croppedImage) {
                    onCropComplete(croppedImage)
                }
            }
        } catch (e) {
            console.error(e)
        }
    }

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
            <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-white rounded-3xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col h-[80vh]"
            >
                <div className="p-4 border-b border-gray-100 flex justify-between items-center">
                    <h3 className="font-bold text-gray-900">{title}</h3>
                    <button onClick={onCancel} className="p-2 hover:bg-gray-100 rounded-full transition-colors font-medium">
                        <X size={20} />
                    </button>
                </div>

                <div className="relative flex-1 bg-gray-900">
                    <Cropper
                        image={image}
                        crop={crop}
                        zoom={zoom}
                        aspect={aspect}
                        cropShape={cropShape}
                        showGrid={true}
                        onCropChange={onCropChange}
                        onCropComplete={onCropCompleteInternal}
                        onZoomChange={onZoomChange}
                    />
                </div>

                <div className="p-6 bg-white border-t border-gray-100">
                    <div className="mb-6">
                        <label className="block text-sm font-medium text-gray-700 mb-2">Aumentar / Diminuir</label>
                        <input
                            type="range"
                            value={zoom}
                            min={1}
                            max={3}
                            step={0.1}
                            aria-labelledby="Zoom"
                            onChange={(e) => setZoom(Number(e.target.value))}
                            className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-rose-500"
                        />
                    </div>

                    <div className="flex gap-3">
                        <button
                            onClick={onCancel}
                            className="flex-1 py-3 text-gray-600 font-bold hover:bg-gray-50 rounded-2xl transition-colors border border-gray-200"
                        >
                            Cancelar
                        </button>
                        <button
                            onClick={handleCrop}
                            className="flex-1 py-3 bg-rose-500 text-white font-bold hover:bg-rose-600 rounded-2xl transition-all shadow-lg hover:shadow-rose-200/50 flex items-center justify-center gap-2"
                        >
                            <Check size={20} />
                            Confirmar Corte
                        </button>
                    </div>
                </div>
            </motion.div>
        </motion.div>
    )
}

export default ImageCropperModal
