import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import FirebaseErrorBoundary from './components/FirebaseErrorBoundary.tsx';
import './index.css';

// Browser translators (Google Translate, Samsung / MIUI browsers) wrap text in <font> tags, and React then fails with
// "Failed to execute 'removeChild' / 'insertBefore' on 'Node'" (buttons stop updating). index.html already asks browsers
// not to translate; this keeps the UI working even for a browser that translates anyway.
if (typeof Node === 'function' && Node.prototype) {
  const originalRemoveChild = Node.prototype.removeChild;
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child.parentNode !== this) {
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };
  const originalInsertBefore = Node.prototype.insertBefore;
  Node.prototype.insertBefore = function <T extends Node>(this: Node, newNode: T, referenceNode: Node | null): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      return newNode;
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };
}

createRoot(document.getElementById('root')!).render(
  <FirebaseErrorBoundary>
    <App />
  </FirebaseErrorBoundary>
);
