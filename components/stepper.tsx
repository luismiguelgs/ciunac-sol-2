"use client";

import React from "react";
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

// Definir las props que el componente Stepper recibirá
interface StepperProps {
    steps: string[]; // Array de las etiquetas de cada paso
    children: React.ReactNode[]; // El contenido de cada paso
    activeStep: number; // El paso actual
    sectioned?: boolean;
    className?: string;
}

export const Stepper: React.FC<StepperProps> = ({ steps, children, activeStep, sectioned = false, className }) => {
    // Calculamos el ancho de cada sección basado en el número de pasos
    const stepWidth = `${100 / steps.length}%`;
    
    return (
        <div className={cn("w-full max-w-5xl mx-auto p-2", className)}>
            {/* Encabezado del Stepper */}
            <div className="flex justify-center items-center relative w-full px-2 md:px-4">
                <div className="relative w-full max-w-2xl">
                    {/* Línea de fondo que atraviesa todos los pasos */}
                    <div className="absolute top-4 h-0.5 bg-border md:top-5"
                        style={{ left: `calc(${stepWidth} / 2)`, right: `calc(${stepWidth} / 2)` }} />
                    
                    {/* Línea de progreso que muestra hasta dónde ha avanzado */}
                    <div 
                        className="absolute top-4 h-0.5 bg-primary transition-all duration-300 ease-in-out md:top-5"
                        style={{ left: `calc(${stepWidth} / 2)`, width: `${activeStep * 100 / steps.length}%` }}
                    />
                    
                    {/* Contenedor de los círculos */}
                    <div className="flex justify-between w-full relative z-10">
                        {steps.map((label, index) => (
                        <div key={index} aria-current={index === activeStep ? "step" : undefined} className="flex min-w-0 flex-col items-center" style={{ width: stepWidth }}>
                            {/* Círculo del paso */}
                            <div
                            className={`flex size-8 items-center justify-center rounded-full border-2 md:size-10
                                ${index <= activeStep ? "border-primary bg-primary text-primary-foreground" :
                                  "border-muted-foreground bg-background text-muted-foreground"}`}
                            >
                            {index + 1}
                            </div>
                            <span className={`mt-2 px-1 text-center text-xs md:text-sm${sectioned ? "" : " min-h-[40px]"}`}>{label}</span>
                        </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Contenido del paso actual */}
            <div className={sectioned ? "mt-6 min-w-0 sm:mt-8" : "mt-8 rounded border p-4"}>
                {children[activeStep]}
            </div>           
        </div>
    );
};

interface StepperControlProps {
    activeStep: number;
    steps: string[];
    setActiveStep: React.Dispatch<React.SetStateAction<number>>;
    type?: "button" | "submit";
    disabled?: boolean;
    disabledPrevious?: boolean;
    disabledNext?: boolean;
    nextLabel?: string;
    size?: "default" | "lg";
}

export function StepperControl({
    activeStep,
    steps,
    setActiveStep,
    type = "button",
    disabled = false,
    disabledPrevious = false,
    disabledNext = false,
    nextLabel,
    size = "default",
}: StepperControlProps) {
    const handleNext = () => {
        if (type === "button") {
            setActiveStep(prev => prev + 1);
        }
        // If type is submit, the form's onSubmit handler will handle the step change
    }

    return (
        <div className={size === "lg" ? "mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between" : "mt-8 flex justify-between"}>
            <Button
                onClick={() => setActiveStep(prev => prev - 1)}
                disabled={activeStep === 0 || disabled || disabledPrevious}
                variant="outline"
                type="button"
                className={size === "lg" ? "min-h-12 w-full rounded-xl px-6 text-base font-semibold sm:w-auto sm:min-w-36" : undefined}
            >
                Anterior
            </Button>
            <Button
                onClick={type === "button" ? handleNext : undefined}
                disabled={disabled || disabledNext}
                type={type}
                className={size === "lg" ? "min-h-12 w-full rounded-xl px-6 text-base font-semibold sm:w-auto sm:min-w-36" : undefined}
            >
                {nextLabel ?? (activeStep === steps.length - 1 ? "Finalizar" : "Siguiente")}
            </Button>
        </div>
    )
}
