import { Check } from "lucide-react";
import { motion } from "framer-motion";

interface Step {
  id: string;
  label: string;
  description?: string;
}

interface StepProgressProps {
  steps: Step[];
  currentStep: number;
  className?: string;
}

export function StepProgress({ steps, currentStep, className = "" }: StepProgressProps) {
  return (
    <div className={`relative ${className}`} data-testid="step-progress">
      <div className="flex items-center justify-between">
        {steps.map((step, index) => {
          const isCompleted = index < currentStep;
          const isCurrent = index === currentStep;
          const isLast = index === steps.length - 1;

          return (
            <div 
              key={step.id} 
              className={`flex items-center ${!isLast ? 'flex-1' : ''}`}
              data-testid={`step-${step.id}`}
            >
              <div className="flex flex-col items-center relative">
                <motion.div
                  className={`w-10 h-10 rounded-full flex items-center justify-center border-2 transition-colors z-10 ${
                    isCompleted
                      ? 'bg-primary border-primary text-primary-foreground'
                      : isCurrent
                      ? 'bg-primary/10 border-primary text-primary'
                      : 'bg-muted border-muted-foreground/30 text-muted-foreground'
                  }`}
                  initial={false}
                  animate={{
                    scale: isCurrent ? 1.1 : 1,
                  }}
                  transition={{ type: "spring", stiffness: 300 }}
                >
                  {isCompleted ? (
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: "spring", stiffness: 500 }}
                    >
                      <Check className="w-5 h-5" />
                    </motion.div>
                  ) : (
                    <span className="text-sm font-medium">{index + 1}</span>
                  )}
                </motion.div>
                <div className="mt-2 text-center hidden sm:block">
                  <p className={`text-sm font-medium ${isCurrent ? 'text-primary' : 'text-muted-foreground'}`}>
                    {step.label}
                  </p>
                  {step.description && (
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {step.description}
                    </p>
                  )}
                </div>
              </div>
              
              {!isLast && (
                <div className="flex-1 h-0.5 mx-2 relative">
                  <div className="absolute inset-0 bg-muted-foreground/20 rounded-full" />
                  <motion.div
                    className="absolute inset-0 bg-primary rounded-full origin-left"
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: isCompleted ? 1 : 0 }}
                    transition={{ duration: 0.3 }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      
      <div className="sm:hidden mt-4 text-center">
        <p className="text-sm font-medium text-primary">
          Step {currentStep + 1}: {steps[currentStep]?.label}
        </p>
        {steps[currentStep]?.description && (
          <p className="text-xs text-muted-foreground mt-0.5">
            {steps[currentStep].description}
          </p>
        )}
      </div>
    </div>
  );
}

export function MiniStepProgress({ 
  totalSteps, 
  currentStep,
  className = ""
}: { 
  totalSteps: number; 
  currentStep: number;
  className?: string;
}) {
  return (
    <div className={`flex items-center gap-1.5 ${className}`} data-testid="mini-step-progress">
      {Array.from({ length: totalSteps }).map((_, index) => (
        <motion.div
          key={index}
          className={`h-1.5 rounded-full transition-colors ${
            index < currentStep
              ? 'bg-primary w-4'
              : index === currentStep
              ? 'bg-primary w-6'
              : 'bg-muted-foreground/30 w-4'
          }`}
          initial={false}
          animate={{
            width: index === currentStep ? 24 : 16,
          }}
          transition={{ duration: 0.2 }}
        />
      ))}
      <span className="ml-2 text-xs text-muted-foreground">
        {currentStep + 1}/{totalSteps}
      </span>
    </div>
  );
}
