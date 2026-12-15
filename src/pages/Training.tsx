import { GraduationCap, Video, BookOpen, Medal, PlayCircle, Calendar, Target, ChatCircle } from '@phosphor-icons/react';
import { motion } from 'framer-motion';
import PageHeader from '../components/ui/PageHeader';

export default function Training() {
  const trainingModules = [
    {
      icon: Video,
      title: 'Vídeo Aulas',
      description: 'Tutoriais em vídeo sobre como usar todas as funcionalidades da plataforma',
      color: 'from-rose-500 to-pink-500',
      iconColor: 'text-rose-600',
      bgColor: 'bg-rose-50',
      borderColor: 'border-rose-200'
    },
    {
      icon: BookOpen,
      title: 'Documentação',
      description: 'Guias completos e passo a passo para cada funcionalidade do sistema',
      color: 'from-blue-500 to-cyan-500',
      iconColor: 'text-blue-600',
      bgColor: 'bg-blue-50',
      borderColor: 'border-blue-200'
    },
    {
      icon: PlayCircle,
      title: 'Primeiros Passos',
      description: 'Tutorial rápido para começar a usar a plataforma em poucos minutos',
      color: 'from-green-500 to-emerald-500',
      iconColor: 'text-green-600',
      bgColor: 'bg-green-50',
      borderColor: 'border-green-200'
    },
    {
      icon: Target,
      title: 'Melhores Práticas',
      description: 'Dicas e estratégias para otimizar seu fluxo de trabalho',
      color: 'from-purple-500 to-violet-500',
      iconColor: 'text-purple-600',
      bgColor: 'bg-purple-50',
      borderColor: 'border-purple-200'
    },
    {
      icon: Calendar,
      title: 'Webinars ao Vivo',
      description: 'Participe de treinamentos ao vivo com nossa equipe de especialistas',
      color: 'from-orange-500 to-amber-500',
      iconColor: 'text-orange-600',
      bgColor: 'bg-orange-50',
      borderColor: 'border-orange-200'
    },
    {
      icon: Medal,
      title: 'Certificados',
      description: 'Ganhe certificados ao completar módulos de treinamento',
      color: 'from-yellow-500 to-amber-500',
      iconColor: 'text-yellow-600',
      bgColor: 'bg-yellow-50',
      borderColor: 'border-yellow-200'
    }
  ];

  return (
    <div className="max-w-7xl mx-auto p-3 sm:p-4 md:p-6">
      {/* Header */}
      <PageHeader
        title="Central de Treinamento"
        subtitle="Aprenda a usar todas as funcionalidades da plataforma"
      />

      {/* Seção de Módulos de Treinamento */}
      <div className="mb-8">
        <div className="flex items-center gap-2 mb-5">
          <BookOpen className="w-5 h-5 text-[var(--ad-primary)]" />
          <h2 className="text-lg sm:text-xl font-bold text-[var(--ad-text)]">
            Módulos Disponíveis
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {trainingModules.map((module, index) => {
            const Icon = module.icon;

            return (
              <motion.div
                key={module.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                className={`relative bg-[var(--ad-surface)] rounded-lg border border-[var(--ad-border)] p-5 sm:p-6 hover:border-[var(--ad-border-hover)] hover:shadow-sm transition-all duration-300 group overflow-hidden`}
              >
                {/* Badge "Em Breve" */}
                <div className="absolute top-3 right-3">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-[var(--ad-primary)] text-white text-xs font-bold rounded-md shadow-sm">
                    <GraduationCap size={10} />
                    EM BREVE
                  </span>
                </div>

                {/* Ícone */}
                <div className={`w-14 h-14 sm:w-16 sm:h-16 ${module.bgColor} rounded-md flex items-center justify-center mb-4 group-hover:scale-110 transition-transform`}>
                  <Icon className={`w-7 h-7 sm:w-8 sm:h-8 ${module.iconColor}`} weight="fill" />
                </div>

                {/* Conteúdo */}
                <h3 className="text-base sm:text-lg font-bold text-[var(--ad-text)] mb-2">
                  {module.title}
                </h3>
                <p className="text-sm text-[var(--ad-text-secondary)] leading-relaxed">
                  {module.description}
                </p>

                {/* Barra de progresso decorativa */}
                <div className="mt-4 pt-4 border-t border-[var(--ad-border)]">
                  <div className="flex items-center justify-between text-xs text-[var(--ad-text-secondary)] mb-2">
                    <span className="font-medium">Status</span>
                    <span className="font-bold">Em desenvolvimento</span>
                  </div>
                  <div className="w-full h-2 bg-[var(--ad-surface-alt)] rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: '45%' }}
                      transition={{ delay: index * 0.1 + 0.3, duration: 0.8 }}
                      className={`h-full bg-gradient-to-r ${module.color} rounded-full opacity-50`}
                    />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Card informativo */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.4 }}
        className="bg-[var(--ad-primary)]/5 rounded-lg border border-[var(--ad-primary)]/20 p-5 sm:p-6"
      >
        <div className="flex items-start gap-4">
          <div className="flex-shrink-0">
            <div className="w-12 h-12 bg-[var(--ad-primary)] rounded-md flex items-center justify-center">
              <GraduationCap className="w-6 h-6 text-white" />
            </div>
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-bold text-[var(--ad-text)] mb-2 flex items-center gap-2">
              <GraduationCap size={20} className="text-[var(--ad-primary)]" />
              Centro de Aprendizado em Breve!
            </h3>
            <p className="text-sm text-[var(--ad-text-secondary)] leading-relaxed mb-3">
              Estamos preparando uma experiência completa de aprendizado para você dominar todos os recursos da plataforma.
              Em breve você terá acesso a vídeos, tutoriais, certificados e muito mais!
            </p>
            <div className="flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--ad-surface)] rounded-md text-xs font-semibold text-[var(--ad-text)] border border-[var(--ad-border)]">
                <Video size={12} className="text-[var(--ad-primary)]" /> Vídeo aulas exclusivas
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--ad-surface)] rounded-md text-xs font-semibold text-[var(--ad-text)] border border-[var(--ad-border)]">
                <BookOpen size={12} className="text-blue-500" /> Biblioteca de conteúdo
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--ad-surface)] rounded-md text-xs font-semibold text-[var(--ad-text)] border border-[var(--ad-border)]">
                <Medal size={12} className="text-yellow-500" /> Sistema de certificação
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--ad-surface)] rounded-md text-xs font-semibold text-[var(--ad-text)] border border-[var(--ad-border)]">
                <ChatCircle size={12} className="text-green-500" /> Suporte ao vivo
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
