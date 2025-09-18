/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import StartScreen from './components/StartScreen';
import Canvas from './components/Canvas';
import WardrobePanel from './components/WardrobeModal';
import OutfitStack from './components/OutfitStack';
import { generateVirtualTryOnImage, generatePoseVariation } from './services/geminiService';
import { OutfitLayer, WardrobeItem, UserProfile } from './types';
import { ChevronDownIcon, ChevronUpIcon, CreditCardIcon, XIcon } from './components/icons';
import { defaultWardrobe } from './wardrobe';
import Footer from './components/Footer';
import { getFriendlyErrorMessage } from './lib/utils';
import Spinner from './components/Spinner';
import { loadUserProfile, saveUserProfile, clearUserProfile } from './lib/localStorage';

const POSE_INSTRUCTIONS = [
  "Full frontal view, hands on hips",
  "Slightly turned, 3/4 view",
  "Side profile view",
  "Jumping in the air, mid-action shot",
  "Walking towards camera",
  "Leaning against a wall",
];

const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const mediaQueryList = window.matchMedia(query);
    const listener = (event: MediaQueryListEvent) => setMatches(event.matches);
    mediaQueryList.addEventListener('change', listener);
    
    if (mediaQueryList.matches !== matches) {
      setMatches(mediaQueryList.matches);
    }

    return () => {
      mediaQueryList.removeEventListener('change', listener);
    };
  }, [query, matches]);

  return matches;
};

const App: React.FC = () => {
  const [isInitializing, setIsInitializing] = useState(true);
  const [modelImageUrl, setModelImageUrl] = useState<string | null>(null);
  const [outfitHistory, setOutfitHistory] = useState<OutfitLayer[]>([]);
  const [currentOutfitIndex, setCurrentOutfitIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [currentPoseIndex, setCurrentPoseIndex] = useState(0);
  const [isSheetCollapsed, setIsSheetCollapsed] = useState(false);
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>(defaultWardrobe);
  
  // New state for closet.city features
  const [userTier, setUserTier] = useState<'free' | 'member'>('free');
  const [tryOnCount, setTryOnCount] = useState(0);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [pendingTryOn, setPendingTryOn] = useState<{garmentFile: File, garmentInfo: WardrobeItem} | null>(null);
  const [purchasedItemIds, setPurchasedItemIds] = useState<string[]>([]);
  const [invitesEarned, setInvitesEarned] = useState(0);
  const [showPurchaseSuccess, setShowPurchaseSuccess] = useState(false);


  const isMobile = useMediaQuery('(max-width: 767px)');

  // Load user profile from localStorage on initial mount
  useEffect(() => {
    const loadedProfile = loadUserProfile();
    if (loadedProfile) {
      setModelImageUrl(loadedProfile.modelImageUrl);
      setOutfitHistory(loadedProfile.outfitHistory);
      setCurrentOutfitIndex(loadedProfile.currentOutfitIndex);
      setWardrobe(loadedProfile.wardrobe);
      setUserTier(loadedProfile.userTier);
      setTryOnCount(loadedProfile.tryOnCount);
      setPurchasedItemIds(loadedProfile.purchasedItemIds);
      setInvitesEarned(loadedProfile.invitesEarned);
    }
    setIsInitializing(false);
  }, []);

  // Save user profile to localStorage whenever it changes
  useEffect(() => {
    if (!isInitializing && modelImageUrl) {
      const profile: UserProfile = {
        modelImageUrl,
        outfitHistory,
        currentOutfitIndex,
        wardrobe,
        userTier,
        tryOnCount,
        purchasedItemIds,
        invitesEarned,
      };
      saveUserProfile(profile);
    }
  }, [
    modelImageUrl,
    outfitHistory,
    currentOutfitIndex,
    wardrobe,
    userTier,
    tryOnCount,
    purchasedItemIds,
    invitesEarned,
    isInitializing
  ]);

  const activeOutfitLayers = useMemo(() => 
    outfitHistory.slice(0, currentOutfitIndex + 1), 
    [outfitHistory, currentOutfitIndex]
  );
  
  const activeGarmentIds = useMemo(() => 
    activeOutfitLayers.map(layer => layer.garment?.id).filter(Boolean) as string[], 
    [activeOutfitLayers]
  );
  
  const displayImageUrl = useMemo(() => {
    if (outfitHistory.length === 0) return modelImageUrl;
    const currentLayer = outfitHistory[currentOutfitIndex];
    if (!currentLayer) return modelImageUrl;
    const poseInstruction = POSE_INSTRUCTIONS[currentPoseIndex];
    return currentLayer.poseImages[poseInstruction] ?? Object.values(currentLayer.poseImages)[0];
  }, [outfitHistory, currentOutfitIndex, currentPoseIndex, modelImageUrl]);

  const availablePoseKeys = useMemo(() => {
    if (outfitHistory.length === 0) return [];
    const currentLayer = outfitHistory[currentOutfitIndex];
    return currentLayer ? Object.keys(currentLayer.poseImages) : [];
  }, [outfitHistory, currentOutfitIndex]);

  const handleModelFinalized = (url: string) => {
    setModelImageUrl(url);
    setOutfitHistory([{
      garment: null,
      poseImages: { [POSE_INSTRUCTIONS[0]]: url }
    }]);
    setCurrentOutfitIndex(0);
  };

  const handleStartOver = () => {
    clearUserProfile();
    setModelImageUrl(null);
    setOutfitHistory([]);
    setCurrentOutfitIndex(0);
    setIsLoading(false);
    setLoadingMessage('');
    setError(null);
    setCurrentPoseIndex(0);
    setIsSheetCollapsed(false);
    setWardrobe(defaultWardrobe);
    setTryOnCount(0);
    setUserTier('free');
    setPurchasedItemIds([]);
    setInvitesEarned(0);
  };

  const executeTryOn = useCallback(async (garmentFile: File, garmentInfo: WardrobeItem) => {
    if (!displayImageUrl || isLoading) return;
    
    const nextLayer = outfitHistory[currentOutfitIndex + 1];
    if (nextLayer && nextLayer.garment?.id === garmentInfo.id) {
        setCurrentOutfitIndex(prev => prev + 1);
        setCurrentPoseIndex(0);
        return;
    }

    setError(null);
    setIsLoading(true);
    setLoadingMessage(`Styling ${garmentInfo.name}...`);

    try {
      const newImageUrl = await generateVirtualTryOnImage(displayImageUrl, garmentFile);
      const currentPoseInstruction = POSE_INSTRUCTIONS[currentPoseIndex];
      
      const newLayer: OutfitLayer = { 
        garment: garmentInfo, 
        poseImages: { [currentPoseInstruction]: newImageUrl } 
      };

      setOutfitHistory(prevHistory => {
        const newHistory = prevHistory.slice(0, currentOutfitIndex + 1);
        return [...newHistory, newLayer];
      });
      setCurrentOutfitIndex(prev => prev + 1);
      
      if(userTier === 'free') {
        setTryOnCount(prev => prev + 1);
      }
      
      setWardrobe(prev => {
        if (prev.find(item => item.id === garmentInfo.id)) return prev;
        return [...prev, garmentInfo];
      });

    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Failed to apply garment'));
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  }, [displayImageUrl, isLoading, currentPoseIndex, outfitHistory, currentOutfitIndex, userTier]);

  const handleGarmentSelect = useCallback((garmentFile: File, garmentInfo: WardrobeItem) => {
    if (isLoading) return;

    if (userTier === 'free' && tryOnCount >= 1) {
        setPendingTryOn({ garmentFile, garmentInfo });
        setIsPaymentModalOpen(true);
    } else {
        executeTryOn(garmentFile, garmentInfo);
    }
  }, [isLoading, userTier, tryOnCount, executeTryOn]);

  const handlePaymentConfirm = () => {
    setIsPaymentModalOpen(false);
    if(pendingTryOn) {
        executeTryOn(pendingTryOn.garmentFile, pendingTryOn.garmentInfo);
        setPendingTryOn(null);
    }
  };
  
  const handlePurchase = (items: WardrobeItem[]) => {
    if (items.length === 0) return;
    const newPurchases = items.filter(item => !purchasedItemIds.includes(item.id));
    if (newPurchases.length === 0) return;

    setPurchasedItemIds(prev => [...prev, ...newPurchases.map(item => item.id)]);
    setUserTier('member');
    setInvitesEarned(prev => prev + newPurchases.length);
    setShowPurchaseSuccess(true);
    setTimeout(() => setShowPurchaseSuccess(false), 5000);
  };

  const handleRemoveLastGarment = () => {
    if (currentOutfitIndex > 0) {
      setCurrentOutfitIndex(prevIndex => prevIndex - 1);
      setCurrentPoseIndex(0);
    }
  };
  
  const handlePoseSelect = useCallback(async (newIndex: number) => {
    if (isLoading || outfitHistory.length === 0 || newIndex === currentPoseIndex) return;
    
    const poseInstruction = POSE_INSTRUCTIONS[newIndex];
    const currentLayer = outfitHistory[currentOutfitIndex];

    if (currentLayer.poseImages[poseInstruction]) {
      setCurrentPoseIndex(newIndex);
      return;
    }

    const baseImageForPoseChange = Object.values(currentLayer.poseImages)[0];
    if (!baseImageForPoseChange) return;

    setError(null);
    setIsLoading(true);
    setLoadingMessage(`Changing pose...`);
    
    const prevPoseIndex = currentPoseIndex;
    setCurrentPoseIndex(newIndex);

    try {
      const newImageUrl = await generatePoseVariation(baseImageForPoseChange, poseInstruction);
      setOutfitHistory(prevHistory => {
        const newHistory = [...prevHistory];
        const updatedLayer = newHistory[currentOutfitIndex];
        updatedLayer.poseImages[poseInstruction] = newImageUrl;
        return newHistory;
      });
    } catch (err) {
      setError(getFriendlyErrorMessage(err, 'Failed to change pose'));
      setCurrentPoseIndex(prevPoseIndex);
    } finally {
      setIsLoading(false);
      setLoadingMessage('');
    }
  }, [currentPoseIndex, outfitHistory, isLoading, currentOutfitIndex]);

  const viewVariants = {
    initial: { opacity: 0, y: 15 },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -15 },
  };

  if (isInitializing) {
    return (
      <div className="w-screen h-screen flex items-center justify-center bg-white">
        <Spinner />
      </div>
    );
  }

  return (
    <div className="font-sans">
      <AnimatePresence mode="wait">
        {!modelImageUrl ? (
          <motion.div
            key="start-screen"
            className="w-screen min-h-screen flex items-start sm:items-center justify-center bg-gray-50 p-4 pb-20"
            variants={viewVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.5, ease: 'easeInOut' }}
          >
            <StartScreen onModelFinalized={handleModelFinalized} />
          </motion.div>
        ) : (
          <motion.div
            key="main-app"
            className="relative flex flex-col h-screen bg-white overflow-hidden"
            variants={viewVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={{ duration: 0.5, ease: 'easeInOut' }}
          >
            <main className="flex-grow relative flex flex-col md:flex-row overflow-hidden">
              <div className="w-full h-full flex-grow flex items-center justify-center bg-white pb-16 relative">
                <Canvas 
                  displayImageUrl={displayImageUrl}
                  onStartOver={handleStartOver}
                  isLoading={isLoading}
                  loadingMessage={loadingMessage}
                  onSelectPose={handlePoseSelect}
                  poseInstructions={POSE_INSTRUCTIONS}
                  currentPoseIndex={currentPoseIndex}
                  availablePoseKeys={availablePoseKeys}
                />
              </div>

              <aside 
                className={`absolute md:relative md:flex-shrink-0 bottom-0 right-0 h-auto md:h-full w-full md:w-1/3 md:max-w-sm bg-white/80 backdrop-blur-md flex flex-col border-t md:border-t-0 md:border-l border-gray-200/60 transition-transform duration-500 ease-in-out ${isSheetCollapsed ? 'translate-y-[calc(100%-4.5rem)]' : 'translate-y-0'} md:translate-y-0`}
                style={{ transitionProperty: 'transform' }}
              >
                  <button 
                    onClick={() => setIsSheetCollapsed(!isSheetCollapsed)} 
                    className="md:hidden w-full h-8 flex items-center justify-center bg-gray-100/50"
                    aria-label={isSheetCollapsed ? 'Expand panel' : 'Collapse panel'}
                  >
                    {isSheetCollapsed ? <ChevronUpIcon className="w-6 h-6 text-gray-500" /> : <ChevronDownIcon className="w-6 h-6 text-gray-500" />}
                  </button>
                  <div className="p-4 md:p-6 pb-20 overflow-y-auto flex-grow flex flex-col gap-8">
                    {error && (
                      <div className="bg-red-100 border-l-4 border-red-500 text-red-700 p-4 mb-4 rounded-md" role="alert">
                        <p className="font-bold">Error</p>
                        <p>{error}</p>
                      </div>
                    )}
                    <OutfitStack 
                      outfitHistory={activeOutfitLayers}
                      onRemoveLastGarment={handleRemoveLastGarment}
                      onPurchase={handlePurchase}
                      purchasedItemIds={purchasedItemIds}
                    />
                    <WardrobePanel
                      onGarmentSelect={handleGarmentSelect}
                      activeGarmentIds={activeGarmentIds}
                      isLoading={isLoading}
                      wardrobe={wardrobe}
                      userTier={userTier}
                      tryOnCount={tryOnCount}
                      onPurchase={handlePurchase}
                      purchasedItemIds={purchasedItemIds}
                    />
                  </div>
              </aside>
            </main>
            <AnimatePresence>
              {isLoading && isMobile && (
                <motion.div
                  className="fixed inset-0 bg-white/80 backdrop-blur-md flex flex-col items-center justify-center z-50"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <Spinner />
                  {loadingMessage && (
                    <p className="text-lg font-serif text-gray-700 mt-4 text-center px-4">{loadingMessage}</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
            <AnimatePresence>
                {isPaymentModalOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ scale: 0.95, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.95, y: 20 }}
                            className="relative bg-white rounded-2xl w-full max-w-sm flex flex-col shadow-xl text-center p-8"
                        >
                            <h2 className="text-2xl font-serif text-gray-900">Unlock Try-On</h2>
                            <p className="mt-2 text-gray-600">
                                Your first try-on is on us! Subsequent try-ons are $1. All fees are refunded if you buy an item.
                            </p>
                            <button
                                onClick={handlePaymentConfirm}
                                className="w-full mt-6 flex items-center justify-center px-8 py-3 text-base font-semibold text-white bg-gray-900 rounded-md hover:bg-gray-700 transition-colors"
                            >
                                <CreditCardIcon className="w-5 h-5 mr-2" />
                                Pay $1 & Continue
                            </button>
                            <button onClick={() => setIsPaymentModalOpen(false)} className="mt-2 text-sm text-gray-500 hover:underline">
                                Cancel
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
            <AnimatePresence>
                {showPurchaseSuccess && (
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 20 }}
                        className="fixed bottom-24 sm:bottom-12 right-1/2 translate-x-1/2 sm:right-12 sm:translate-x-0 bg-gray-900 text-white p-4 rounded-lg shadow-lg z-50 w-11/12 max-w-sm"
                    >
                        <h3 className="font-bold font-serif">Purchase Complete!</h3>
                        <p className="text-sm">You're now a member with unlimited try-ons. You've earned {invitesEarned === 1 ? '1 invite' : `${invitesEarned} invites`}.</p>
                         <p className="text-xs mt-2 opacity-70">Share your code: C1TY-R0CK5</p>
                    </motion.div>
                )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <Footer isOnDressingScreen={!!modelImageUrl} />
    </div>
  );
};

export default App;