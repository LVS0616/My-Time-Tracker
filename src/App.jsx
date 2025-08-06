import React, { useState, useEffect, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { getFirestore, collection, onSnapshot, doc, setDoc, addDoc, serverTimestamp, updateDoc, deleteDoc } from 'firebase/firestore';
import {
  Clock,
  Play,
  Pause,
  Trash2,
  Plus,
  Edit,
  User,
  RotateCcw,
  Check,
  X,
  Hourglass,
  CalendarDays
} from 'lucide-react';
import { format, differenceInMinutes, parseISO } from 'date-fns';

// Firebase configuration from the environment
const firebaseConfig = {
  apiKey: "AIzaSyDBJPbWA1uvJ-weKDLvTCRqZpAin3gMri0",
  authDomain: "lvs-time-tracker.firebaseapp.com",
  projectId: "lvs-time-tracker",
  storageBucket: "lvs-time-tracker.firebasestorage.app",
  messagingSenderId: "468160385346",
  appId: "1:468160385346:web:b09823eb4520808c04b8db",
  measurementId: "G-2L5HG3N64F"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Helper function to format time
const formatDuration = (minutes) => {
  if (minutes < 0) return '0h 0m';
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m`;
};

// Main App Component
const App = () => {
  const [clients, setClients] = useState([]);
  const [selectedClient, setSelectedClient] = useState(null);
  const [timerIsRunning, setTimerIsRunning] = useState(false);
  const [startTime, setStartTime] = useState(null);
  const [elapsedTime, setElapsedTime] = useState(0);
  const [newClientName, setNewClientName] = useState('');
  const [newBudgetHours, setNewBudgetHours] = useState(10);
  const [editingClientId, setEditingClientId] = useState(null);
  const [editedClientName, setEditedClientName] = useState('');
  const [editedBudgetHours, setEditedBudgetHours] = useState(0);
  const [workDescription, setWorkDescription] = useState('');
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [userId, setUserId] = useState(null);
  const timerRef = useRef(null);
  const [showModal, setShowModal] = useState(false);
  const [modalClient, setModalClient] = useState(null);
  const [deleteEntryModal, setDeleteEntryModal] = useState(false);
  const [entryToDelete, setEntryToDelete] = useState(null);

  // Auth state listener and Firestore setup
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setUserId(user.uid);
        setIsAuthReady(true);
        console.log('Signed in with user ID:', user.uid);
      } else {
        console.log('Signing in anonymously...');
        if (initialAuthToken) {
          signInWithCustomToken(auth, initialAuthToken).catch(console.error);
        } else {
          signInAnonymously(auth).catch(console.error);
        }
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // Firestore listener for clients
  useEffect(() => {
    if (!isAuthReady || !userId) return;

    const clientsCollection = collection(db, 'artifacts', appId, 'users', userId, 'clients');
    const unsubscribe = onSnapshot(clientsCollection, (snapshot) => {
      const clientsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        timeLogs: doc.data().timeLogs || [],
      }));
      setClients(clientsData);
      console.log('Clients updated:', clientsData);
    });

    return () => unsubscribe();
  }, [isAuthReady, userId]);

  // Timer logic
  useEffect(() => {
    if (timerIsRunning) {
      timerRef.current = setInterval(() => {
        setElapsedTime(differenceInMinutes(new Date(), startTime));
      }, 60000); // Update every minute
    } else {
      clearInterval(timerRef.current);
      setElapsedTime(0);
    }

    return () => clearInterval(timerRef.current);
  }, [timerIsRunning, startTime]);

  // CRUD for clients
  const handleAddClient = async () => {
    if (!newClientName || !newBudgetHours || !userId) return;
    try {
      await addDoc(collection(db, 'artifacts', appId, 'users', userId, 'clients'), {
        name: newClientName,
        budgetMinutes: newBudgetHours * 60,
        usedMinutes: 0,
        timeLogs: [],
        createdAt: serverTimestamp(),
        lastBillingCycleReset: serverTimestamp(),
      });
      setNewClientName('');
      setNewBudgetHours(10);
      console.log('Client added successfully.');
    } catch (e) {
      console.error('Error adding client:', e);
    }
  };

  const handleDeleteClient = async (id) => {
    if (!userId) return;
    try {
      await deleteDoc(doc(db, 'artifacts', appId, 'users', userId, 'clients', id));
      if (selectedClient?.id === id) {
        setSelectedClient(null);
        setTimerIsRunning(false);
      }
      console.log('Client deleted successfully.');
    } catch (e) {
      console.error('Error deleting client:', e);
    }
  };

  const handleEditClient = async (id) => {
    if (!editedClientName || !editedBudgetHours || !userId) return;
    try {
      await updateDoc(doc(db, 'artifacts', appId, 'users', userId, 'clients', id), {
        name: editedClientName,
        budgetMinutes: editedBudgetHours * 60,
      });
      setEditingClientId(null);
      console.log('Client updated successfully.');
    } catch (e) {
      console.error('Error updating client:', e);
    }
  };

  // Timer actions
  const startTimer = () => {
    if (!selectedClient || timerIsRunning) return;
    setStartTime(new Date());
    setTimerIsRunning(true);
    console.log('Timer started for:', selectedClient.name);
  };

  const stopTimer = async () => {
    if (!timerIsRunning || !selectedClient || !userId) return;

    const stopTime = new Date();
    const durationMinutes = differenceInMinutes(stopTime, startTime);

    if (durationMinutes > 0) {
      const newLog = {
        startTime: startTime.toISOString(),
        endTime: stopTime.toISOString(),
        durationMinutes,
        description: workDescription,
        createdAt: serverTimestamp(),
      };

      const updatedTimeLogs = [newLog, ...selectedClient.timeLogs];
      const updatedUsedMinutes = selectedClient.usedMinutes + durationMinutes;

      try {
        const clientRef = doc(db, 'artifacts', appId, 'users', userId, 'clients', selectedClient.id);
        await updateDoc(clientRef, {
          usedMinutes: updatedUsedMinutes,
          timeLogs: updatedTimeLogs,
        });
        console.log('Timer stopped and log saved.');
      } catch (e) {
        console.error('Error saving time log:', e);
      }
    }

    setTimerIsRunning(false);
    setWorkDescription('');
    setStartTime(null);
  };

  const handleDeleteTimeEntry = async () => {
    if (!entryToDelete || !selectedClient || !userId) return;
    const { id, log } = entryToDelete;

    const updatedTimeLogs = selectedClient.timeLogs.filter(entry => entry !== log);
    const updatedUsedMinutes = selectedClient.usedMinutes - log.durationMinutes;

    try {
      const clientRef = doc(db, 'artifacts', appId, 'users', userId, 'clients', selectedClient.id);
      await updateDoc(clientRef, {
        usedMinutes: updatedUsedMinutes,
        timeLogs: updatedTimeLogs,
      });
      console.log('Time entry deleted successfully.');
      setDeleteEntryModal(false);
      setEntryToDelete(null);
    } catch (e) {
      console.error('Error deleting time entry:', e);
    }
  };

  // Billing cycle reset
  const handleResetBillingCycle = async (client) => {
    if (!client || !userId) return;
    try {
      const clientRef = doc(db, 'artifacts', appId, 'users', userId, 'clients', client.id);
      await updateDoc(clientRef, {
        usedMinutes: 0,
        timeLogs: [],
        lastBillingCycleReset: serverTimestamp(),
      });
      console.log('Billing cycle reset for:', client.name);
      setShowModal(false);
    } catch (e) {
      console.error('Error resetting billing cycle:', e);
    }
  };

  const openResetModal = (client) => {
    setModalClient(client);
    setShowModal(true);
  };

  const openDeleteEntryModal = (log, index) => {
    setEntryToDelete({ log, index });
    setDeleteEntryModal(true);
  };

  const availableMinutes = selectedClient ? selectedClient.budgetMinutes - selectedClient.usedMinutes : 0;
  const usedPercentage = selectedClient ? (selectedClient.usedMinutes / selectedClient.budgetMinutes) * 100 : 0;

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-50 p-4 font-sans">
      <div className="container mx-auto max-w-7xl">
        <h1 className="text-4xl font-extrabold mb-8 text-center text-indigo-600 dark:text-indigo-400">
          Professional Services Time Tracker
        </h1>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Client List */}
          <div className="md:col-span-1 bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
            <h2 className="text-2xl font-bold mb-4 flex items-center">
              <User className="mr-2" />
              Clients
            </h2>
            <div className="space-y-4 mb-6">
              {clients.map((client) => (
                <div
                  key={client.id}
                  className={`flex items-center justify-between p-4 rounded-xl cursor-pointer transition-all duration-200 ease-in-out ${
                    selectedClient?.id === client.id ? 'bg-indigo-100 dark:bg-indigo-900' : 'bg-gray-50 dark:bg-gray-700 hover:bg-gray-100 dark:hover:bg-gray-600'
                  }`}
                  onClick={() => {
                    if (timerIsRunning) {
                      alert("Please stop the current timer before selecting a new client.");
                    } else {
                      setSelectedClient(client);
                    }
                  }}
                >
                  <div className="flex-1">
                    {editingClientId === client.id ? (
                      <div className="flex flex-col">
                        <input
                          type="text"
                          value={editedClientName}
                          onChange={(e) => setEditedClientName(e.target.value)}
                          className="w-full mb-2 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50 border border-gray-300 dark:border-gray-600 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                        <div className="flex items-center">
                          <input
                            type="number"
                            value={editedBudgetHours}
                            onChange={(e) => setEditedBudgetHours(parseInt(e.target.value))}
                            className="w-20 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50 border border-gray-300 dark:border-gray-600 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                            min="0"
                          />
                          <span className="ml-2 text-sm text-gray-500 dark:text-gray-400">hours</span>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h3 className="font-semibold text-lg">{client.name}</h3>
                        <p className="text-sm text-gray-500 dark:text-gray-400">
                          <span className="font-medium text-gray-600 dark:text-gray-300">{formatDuration(client.usedMinutes)}</span> used out of <span className="font-medium text-gray-600 dark:text-gray-300">{formatDuration(client.budgetMinutes)}</span>
                        </p>
                      </>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    {editingClientId === client.id ? (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEditClient(client.id);
                          }}
                          className="p-2 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-800 rounded-full transition-colors"
                        >
                          <Check size={20} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingClientId(null);
                          }}
                          className="p-2 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-800 rounded-full transition-colors"
                        >
                          <X size={20} />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingClientId(client.id);
                            setEditedClientName(client.name);
                            setEditedBudgetHours(client.budgetMinutes / 60);
                          }}
                          className="p-2 text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors"
                        >
                          <Edit size={20} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteClient(client.id);
                          }}
                          className="p-2 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-800 rounded-full transition-colors"
                        >
                          <Trash2 size={20} />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            openResetModal(client);
                          }}
                          className="p-2 text-indigo-500 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-800 rounded-full transition-colors"
                        >
                          <RotateCcw size={20} />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Add New Client Form */}
            <div className="mt-8 pt-4 border-t border-gray-200 dark:border-gray-700">
              <h3 className="font-semibold text-lg mb-2">Add New Client</h3>
              <div className="flex flex-col space-y-2">
                <input
                  type="text"
                  placeholder="Client Name"
                  value={newClientName}
                  onChange={(e) => setNewClientName(e.target.value)}
                  className="w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50 border border-gray-300 dark:border-gray-600 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <div className="flex items-center">
                  <input
                    type="number"
                    placeholder="Budget Hours (e.g., 10)"
                    value={newBudgetHours}
                    onChange={(e) => setNewBudgetHours(parseInt(e.target.value))}
                    className="w-full bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50 border border-gray-300 dark:border-gray-600 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    min="0"
                  />
                  <span className="ml-2 text-sm text-gray-500 dark:text-gray-400">hours</span>
                </div>
                <button
                  onClick={handleAddClient}
                  className="w-full bg-indigo-600 text-white rounded-md p-2 flex items-center justify-center font-semibold hover:bg-indigo-700 transition-colors"
                >
                  <Plus size={20} className="mr-2" />
                  Add Client
                </button>
              </div>
            </div>
          </div>

          {/* Timer and Time Log */}
          <div className="md:col-span-2 space-y-8">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
              {selectedClient ? (
                <>
                  <h2 className="text-2xl font-bold mb-4 flex items-center justify-between">
                    <span className="flex items-center">
                      <Clock className="mr-2" />
                      Timer for {selectedClient.name}
                    </span>
                  </h2>
                  <div className="flex flex-col items-center justify-center p-8 bg-gray-50 dark:bg-gray-700 rounded-xl mb-4">
                    <div className="text-5xl font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {formatDuration(selectedClient.usedMinutes + (timerIsRunning ? elapsedTime : 0))}
                    </div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
                      Used this billing cycle
                    </p>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5 mb-4">
                    <div
                      className="bg-indigo-600 h-2.5 rounded-full transition-all duration-500"
                      style={{ width: `${Math.min(usedPercentage, 100)}%` }}
                    ></div>
                  </div>
                  <p className="text-sm text-center mb-4 text-gray-600 dark:text-gray-300">
                    Remaining: {formatDuration(availableMinutes - (timerIsRunning ? elapsedTime : 0))}
                  </p>
                  <textarea
                    placeholder="Describe the work you're doing..."
                    value={workDescription}
                    onChange={(e) => setWorkDescription(e.target.value)}
                    className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md mb-4 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-50 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    rows="3"
                  ></textarea>
                  <div className="flex justify-center space-x-4">
                    {!timerIsRunning ? (
                      <button
                        onClick={startTimer}
                        disabled={!selectedClient || !workDescription}
                        className={`bg-green-600 text-white rounded-full p-4 shadow-lg flex items-center font-bold text-lg hover:bg-green-700 transition-colors ${
                          !selectedClient || !workDescription ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                      >
                        <Play size={24} className="mr-2" />
                        Start
                      </button>
                    ) : (
                      <button
                        onClick={stopTimer}
                        className="bg-red-600 text-white rounded-full p-4 shadow-lg flex items-center font-bold text-lg hover:bg-red-700 transition-colors"
                      >
                        <Pause size={24} className="mr-2" />
                        Stop
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <div className="text-center p-8 text-gray-500 dark:text-gray-400">
                  <Clock size={48} className="mx-auto mb-4" />
                  <p className="text-lg">Select a client to start the timer.</p>
                </div>
              )}
            </div>

            {/* Time Log Table */}
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-6">
              <h2 className="text-2xl font-bold mb-4 flex items-center">
                <Hourglass className="mr-2" />
                Time Logs
              </h2>
              {selectedClient?.timeLogs.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                    <thead className="bg-gray-50 dark:bg-gray-700">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          <CalendarDays size={16} className="inline-block mr-1" /> Date
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          Duration
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          Description
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-300 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                      {selectedClient.timeLogs.map((log, index) => (
                        <tr key={index}>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                            {format(parseISO(log.startTime), 'MMM d, yyyy h:mm a')}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900 dark:text-gray-50">
                            {formatDuration(log.durationMinutes)}
                          </td>
                          <td className="px-6 py-4 whitespace-normal text-sm text-gray-500 dark:text-gray-400">
                            {log.description}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                            <button
                              onClick={() => openDeleteEntryModal(log, index)}
                              className="text-red-600 hover:text-red-900 transition-colors"
                            >
                              <Trash2 size={18} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-center text-gray-500 dark:text-gray-400">
                  No time logs yet. Start the timer to add an entry.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* User ID Display */}
        <div className="mt-8 text-center text-sm text-gray-500 dark:text-gray-400">
          User ID: {userId || 'Authenticating...'}
        </div>

        {/* Reset Billing Cycle Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-6 w-full max-w-sm">
              <h3 className="text-xl font-bold mb-4 text-gray-900 dark:text-gray-50">
                Reset Billing Cycle
              </h3>
              <p className="text-gray-700 dark:text-gray-300 mb-6">
                Are you sure you want to reset the billing cycle for **{modalClient?.name}**? This will delete all time logs and reset the used time to zero. This action cannot be undone.
              </p>
              <div className="flex justify-end space-x-2">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-md hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleResetBillingCycle(modalClient)}
                  className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors font-semibold"
                >
                  Reset Cycle
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Delete Entry Modal */}
        {deleteEntryModal && (
          <div className="fixed inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center p-4 z-50">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-6 w-full max-w-sm">
              <h3 className="text-xl font-bold mb-4 text-gray-900 dark:text-gray-50">
                Delete Time Entry
              </h3>
              <p className="text-gray-700 dark:text-gray-300 mb-6">
                Are you sure you want to delete this time entry? This action cannot be undone.
              </p>
              <div className="flex justify-end space-x-2">
                <button
                  onClick={() => setDeleteEntryModal(false)}
                  className="px-4 py-2 bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 rounded-md hover:bg-gray-300 dark:hover:bg-gray-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteTimeEntry}
                  className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 transition-colors font-semibold"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default App;