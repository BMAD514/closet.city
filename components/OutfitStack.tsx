/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import { OutfitLayer, WardrobeItem } from '../types';
import { Trash2Icon, CreditCardIcon } from './icons';

interface OutfitStackProps {
  outfitHistory: OutfitLayer[];
  onRemoveLastGarment: () => void;
  onPurchase: (items: WardrobeItem[]) => void;
  purchasedItemIds: string[];
}

const OutfitStack: React.FC<OutfitStackProps> = ({ outfitHistory, onRemoveLastGarment, onPurchase, purchasedItemIds }) => {
  const currentOutfitItems = outfitHistory.slice(1).map(layer => layer.garment).filter(Boolean) as WardrobeItem[];
  const totalCost = currentOutfitItems.reduce((acc, item) => acc + item.price, 0);
  const unpurchasedItems = currentOutfitItems.filter(item => !purchasedItemIds.includes(item.id));
  const unpurchasedCost = unpurchasedItems.reduce((acc, item) => acc + item.price, 0);

  return (
    <div className="flex flex-col">
      <h2 className="text-xl font-serif tracking-wider text-gray-800 border-b border-gray-400/50 pb-2 mb-3">Your Look</h2>
      <div className="space-y-2 flex-grow">
        {outfitHistory.map((layer, index) => (
          <div
            key={layer.garment?.id || 'base'}
            className="flex items-center justify-between bg-white/50 p-2 rounded-lg animate-fade-in border border-gray-200/80"
          >
            <div className="flex items-center overflow-hidden">
                <span className="flex-shrink-0 flex items-center justify-center w-6 h-6 mr-3 text-xs font-bold text-gray-600 bg-gray-200 rounded-full">
                  {index + 1}
                </span>
                {layer.garment && (
                    <img src={layer.garment.url} alt={layer.garment.name} className="flex-shrink-0 w-12 h-12 object-cover rounded-md mr-3" />
                )}
                <div className="flex flex-col overflow-hidden">
                  <span className="font-semibold text-gray-800 truncate" title={layer.garment?.name}>
                    {layer.garment ? layer.garment.name : 'Base Model'}
                  </span>
                  {layer.garment && (
                    <span className={`text-sm ${purchasedItemIds.includes(layer.garment.id) ? 'text-gray-400 line-through' : 'text-gray-600'}`}>
                      ${layer.garment.price.toFixed(2)}
                    </span>
                  )}
                </div>
            </div>
            {index > 0 && index === outfitHistory.length - 1 && (
               <button
                onClick={onRemoveLastGarment}
                className="flex-shrink-0 text-gray-500 hover:text-red-600 transition-colors p-2 rounded-md hover:bg-red-50"
                aria-label={`Remove ${layer.garment?.name}`}
              >
                <Trash2Icon className="w-5 h-5" />
              </button>
            )}
          </div>
        ))}
        {outfitHistory.length === 1 && (
            <p className="text-center text-sm text-gray-500 pt-4">Your stacked items will appear here. Select an item from the wardrobe below.</p>
        )}
      </div>

      {currentOutfitItems.length > 0 && (
        <div className="mt-6 pt-4 border-t border-gray-300/70">
          <div className="flex justify-between items-center text-lg font-serif">
            <span>Total:</span>
            <span className="font-bold tracking-wider">${unpurchasedCost.toFixed(2)}</span>
          </div>
          {unpurchasedCost < totalCost && (
             <p className="text-right text-xs text-gray-500 line-through">${totalCost.toFixed(2)}</p>
          )}
          <button
            onClick={() => onPurchase(unpurchasedItems)}
            disabled={unpurchasedItems.length === 0}
            className="mt-4 w-full flex items-center justify-center text-center bg-gray-900 text-white font-semibold py-3 px-4 rounded-lg transition-colors duration-200 ease-in-out hover:bg-gray-700 active:scale-95 text-base disabled:bg-gray-400 disabled:cursor-not-allowed"
          >
            <CreditCardIcon className="w-5 h-5 mr-2" />
            Buy Outfit
          </button>
        </div>
      )}
    </div>
  );
};

export default OutfitStack;