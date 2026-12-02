export function Card({ children, className = '', as: Tag = 'div' }: { children: React.ReactNode; className?: string; as?: 'div' | 'li' | 'section' | 'article' }) {
  return <Tag className={'carte ' + className}>{children}</Tag>;
}
