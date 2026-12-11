'use client'
import React from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Path, FieldValues, UseFormReturn } from 'react-hook-form'
import { isPdf } from '@/lib/utils'
import Image from 'next/image'
import { FileUploaderCard } from './file-uploader-card'
import { CloudUpload } from 'lucide-react'

type Props<T extends FieldValues = FieldValues> = {
	form: UseFormReturn<T>;
	field: Path<T>;
	label: string;
	dni: string;
	folder: 'dnis' | 'vouchers' | 'becas';
	disabled?: boolean;
	accept?: string;
	validateFile?: (file: File) => string | null;
}

export default function UploadImage<T extends FieldValues>({
	form,
	field,
	label,
	dni,
	folder,
	disabled = false,
	accept,
	validateFile,
}: Props<T>) {
	const toDrivePreview = (url?: string) => {
		if (!url) return url
		try {
			const u = new URL(url)
			if (u.hostname === 'drive.google.com') {
				// Patterns: /file/d/{id}/view or open?id={id}
				const match = u.pathname.match(/\/d\/([^/]+)\//)
				const id = match?.[1] || u.searchParams.get('id')
				if (id) return `https://drive.google.com/uc?export=view&id=${id}`
			}
		} catch {
			// ignore
		}
		return url
	}
	return (
		<div>
			<Card className='mb-2'>
				<CardContent className="flex justify-center items-center p-4">
					{
						form.watch(field) ? (
							<React.Fragment>
								{
									isPdf(form.watch(field)) ? (
										<Image
											src={'/images/pdf.png'}
											width={250}
											height={250}
											alt={label}
											className="rounded-md object-contain h-[250px]"
										/>
									) : (
										<Image
											src={toDrivePreview(form.watch(field)) ?? '/images/upload.svg'}
											width={250}
											height={250}
											alt={label}
											className="rounded-md object-contain h-[250px]"
										/>
									)
								}
							</React.Fragment>
						) : (
							<React.Fragment>
								<Image
									src={'/images/upload.svg'}
									width={250}
									height={250}
									alt={label}
									className="rounded-md object-contain h-[250px]"
								/>
							</React.Fragment>
						)
					}
				</CardContent>
			</Card>
			<FileUploaderCard
				name={field}
				label={label}
				dni={dni}
				folder={folder}
				icon={CloudUpload}
				disabled={disabled}
				accept={accept}
				validateFile={validateFile}
			/>
		</div>
	)
}
